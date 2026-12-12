import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RealmDB } from '../server/db.js';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mu-db-test-'));
}

test('SQLite WAL DB: async register/login, atomic auctions (anti-duplication), atomic trades, guilds & bans', async () => {
  const dir = makeTempDir();
  const db = new RealmDB({ dataDir: dir, dbFileName: 'test.sqlite' });
  try {
    assert.equal(db.engine, 'sqlite');

    // 1. Register two accounts with async scrypt (register ignores client Zen/items -> authoritative Lv.1 starter!)
    const rA = await db.register('seller1', 'pass1234', {
      playerName: 'SellerOne', classId: 'dk', factionId: 'alliance', zen: 999999,
      inventory: [{ uid: 'client_fake', name: 'Hack', slot: 'weapon', plus: 15, value: 999999 }]
    });
    assert.equal(rA.ok, true);
    assert.equal(rA.account.character.zen, 950, 'Register must ignore hacked client Zen');
    assert.equal(rA.account.character.inventory.some(i => i.uid === 'client_fake'), false, 'Register must ignore fabricated client items');

    // Seed server-trusted items for AH/Trade unit tests
    db.setCharacterTrusted('seller1', {
      ...rA.account.character,
      zen: 1000,
      inventory: [
        { uid: 'itm_boe_1', name: 'Espada de Acero', slot: 'weapon', rarity: 'rare', plus: 5, value: 300, bind: 'BoE' },
        { uid: 'itm_bop_1', name: 'Escudo Ligado', slot: 'offhand', rarity: 'epic', plus: 7, value: 500, bind: 'BoP' }
      ]
    });

    const rB = await db.register('buyer1', 'pass5678', {
      playerName: 'BuyerOne', classId: 'dw', factionId: 'alliance'
    });
    assert.equal(rB.ok, true);
    db.setCharacterTrusted('buyer1', {
      ...rB.account.character,
      zen: 1200,
      inventory: [
        { uid: 'itm_staff_1', name: 'Báculo Arcano', slot: 'weapon', rarity: 'rare', plus: 4, value: 250, bind: 'BoE' }
      ]
    });

    // Wrong password rejected
    const badLogin = await db.login('seller1', 'wrongpass');
    assert.equal(badLogin.ok, false);
    const okLogin = await db.login('seller1', 'pass1234');
    assert.equal(okLogin.ok, true);

    // 2. Authoritative Auction House anti-duplication & BoP protection
    const fakePost = db.postAuctionAuthoritative({ accountKey: 'seller1', itemUid: 'non_existent', sellerName: 'SellerOne', buyout: 500 });
    assert.equal(fakePost.ok, false, 'Cannot list non-existent item');

    const bopPost = db.postAuctionAuthoritative({ accountKey: 'seller1', itemUid: 'itm_bop_1', sellerName: 'SellerOne', buyout: 500 });
    assert.equal(bopPost.ok, false, 'Cannot list BoP item');

    const goodPost = db.postAuctionAuthoritative({ accountKey: 'seller1', itemUid: 'itm_boe_1', sellerName: 'SellerOne', buyout: 600 });
    assert.equal(goodPost.ok, true);
    assert.equal(goodPost.updatedInventory.some(i => i.uid === 'itm_boe_1'), false, 'Item atomically removed from seller inventory');

    // Duplicate listing attempt must fail!
    const dupPost = db.postAuctionAuthoritative({ accountKey: 'seller1', itemUid: 'itm_boe_1', sellerName: 'SellerOne', buyout: 600 });
    assert.equal(dupPost.ok, false, 'Cannot duplicate-list already posted item');

    // Buyer purchases atomically -> Zen deducted & item added!
    const buyRes = db.buyAuctionAuthoritative({ listingId: goodPost.listing.id, buyerAccountKey: 'buyer1' });
    assert.equal(buyRes.ok, true);
    assert.equal(buyRes.buyerZen, 600);
    const buyerAcc = db.getAccount('buyer1');
    assert.ok(buyerAcc.character.inventory.some(i => i.uid === 'itm_boe_1'));

    // Offline payout crediting
    db.creditOfflineSale('seller1', 600, 'Vendiste Espada de Acero');
    const claimed = db.claimPendingSales('seller1');
    assert.equal(claimed.zen, 600);
    assert.equal(db.getAccount('seller1').character.zen, 1600);

    // 3. Atomic Direct Player Trade
    const tr = db.executeAtomicTrade({
      accKeyA: 'buyer1', offerZenA: 100, offerUidsA: ['itm_staff_1'],
      accKeyB: 'seller1', offerZenB: 250, offerUidsB: []
    });
    assert.equal(tr.ok, true);
    assert.equal(db.getAccount('buyer1').character.zen, 750);
    assert.equal(db.getAccount('seller1').character.zen, 1450);
    assert.ok(db.getAccount('seller1').character.inventory.some(i => i.uid === 'itm_staff_1'));

    // 4. Guilds + Shared Bank + Ranks
    const gRes = db.createGuild({ leaderAccount: 'seller1', name: 'Orden de Lorencia', tag: 'MU' });
    assert.equal(gRes.ok, true);
    assert.equal(gRes.guild.tag, 'MU');
    assert.equal(gRes.newZen, 950); // 1450 - 500 creation fee

    const jRes = db.joinGuild('buyer1', gRes.guild.id);
    assert.equal(jRes.ok, true);
    assert.equal(jRes.guild.members.length, 2);

    const depRes = db.guildBankTransfer('buyer1', 200, 'deposit');
    assert.equal(depRes.ok, true);
    assert.equal(depRes.guild.bankZen, 200);

    // Regular member cannot withdraw
    const badW = db.guildBankTransfer('buyer1', 100, 'withdraw');
    assert.equal(badW.ok, false);

    // Promote buyer1 to officer -> now can withdraw
    assert.equal(db.setGuildRank('seller1', 'buyer1', 'officer').ok, true);
    const okW = db.guildBankTransfer('buyer1', 100, 'withdraw');
    assert.equal(okW.ok, true);
    assert.equal(okW.guild.bankZen, 100);

    // 5. Admin Ban blocks login
    assert.equal(db.banAccount('admin', 'buyer1', 'Speed hack').ok, true);
    const bannedLogin = await db.login('buyer1', 'pass5678');
    assert.equal(bannedLogin.ok, false);
    assert.match(bannedLogin.error, /suspendida/i);
    assert.equal(db.unbanAccount('admin', 'buyer1').ok, true);
    assert.equal((await db.login('buyer1', 'pass5678')).ok, true);

    // 6. Auction House 2.0: Jewel stacks, Cancel own listing (atomic restore), & Persistent auction_history
    const sChar = db.getAccount('seller1').character;
    sChar.jewels = { bless: 6, soul: 4, chaos: 2, life: 1, harmony: 1 };
    db.setCharacterTrusted('seller1', sChar);

    // Post 3x Bless for 450 Zen -> deducts atomically
    const jPost = db.postAuctionAuthoritative({
      accountKey: 'seller1', type: 'jewel', jewelKey: 'bless', qty: 3, sellerName: 'SellerOne', buyout: 450
    });
    assert.equal(jPost.ok, true);
    assert.equal(db.getAccount('seller1').character.jewels.bless, 3);

    // Non-owner CANNOT cancel seller1's listing
    const hijackCancel = db.cancelAuctionAuthoritative({ listingId: jPost.listing.id, accountKey: 'buyer1' });
    assert.equal(hijackCancel.ok, false, 'Non-owner must not be able to cancel another player listing');

    // Owner cancels -> 3x Bless restored atomically!
    const okCancel = db.cancelAuctionAuthoritative({ listingId: jPost.listing.id, accountKey: 'seller1' });
    assert.equal(okCancel.ok, true);
    assert.equal(db.getAccount('seller1').character.jewels.bless, 6, 'Cancelled jewel stack must be restored to seller');

    // Re-post 2x Soul & buy by buyer1 -> buyer receives 2x Soul & persistent auction_history logs both sales!
    const jPost2 = db.postAuctionAuthoritative({
      accountKey: 'seller1', type: 'jewel', jewelKey: 'soul', qty: 2, sellerName: 'SellerOne', buyout: 300
    });
    assert.equal(jPost2.ok, true);
    const buyerSoulBefore = db.getAccount('buyer1').character.jewels?.soul || 0;
    const jBuy = db.buyAuctionAuthoritative({ listingId: jPost2.listing.id, buyerAccountKey: 'buyer1', buyerName: 'BuyerOne' });
    assert.equal(jBuy.ok, true);
    assert.equal(db.getAccount('buyer1').character.jewels.soul, buyerSoulBefore + 2);

    const hist = db.getAuctionHistory(20);
    assert.ok(hist.length >= 2, `Expected at least 2 auction_history entries, got ${hist.length}`);
    assert.equal(hist[0].type, 'jewel');
    assert.equal(hist[0].buyout, 300);
    assert.equal(hist[0].buyer, 'BuyerOne');
    assert.match(hist[0].label, /2x.*Soul/i);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SQLite legacy single-char migration, 7-slot multi-character CRUD & atomic Shared Account Stash', async () => {
  const dir = makeTempDir();
  const dbFile = 'legacy_upgrade.sqlite';
  const sqliteMod = await import('node:sqlite');

  // 1. Seed a legacy single-character VPS SQLite schema (NO characters_json, active_char_id, or stash_json columns)
  const rawSql = new sqliteMod.DatabaseSync(path.join(dir, dbFile));
  rawSql.exec(`
    CREATE TABLE accounts (
      username TEXT PRIMARY KEY,
      pass_hash TEXT NOT NULL,
      session_token TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      banned_reason TEXT,
      guild_id TEXT,
      guild_rank TEXT DEFAULT 'member',
      pending_zen INTEGER NOT NULL DEFAULT 0,
      sales_log_json TEXT NOT NULL DEFAULT '[]',
      character_json TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  const legacyChar = {
    playerName: 'OldVeteran',
    classId: 'dk',
    factionId: 'alliance',
    level: 28,
    masterLevel: 0,
    zen: 4200,
    jewels: { bless: 5, soul: 2, chaos: 1, life: 1, harmony: 1 },
    equipment: { weapon: { uid: 'leg_w', name: 'Knight Blade', slot: 'weapon', iLvl: 42, plus: 7 } },
    inventory: [
      { uid: 'leg_boe_1', name: 'Dragon Helm', slot: 'helm', rarity: 'epic', plus: 6, iLvl: 44, value: 450, bind: 'BoE' },
      { uid: 'leg_bop_1', name: 'Reliquia BoP', slot: 'ring', rarity: 'epic', plus: 4, iLvl: 40, value: 300, bind: 'BoP' },
      { uid: 'leg_box_1', name: 'Box of Kundun +2', slot: 'box', isBox: true, boxTier: 2, rarity: 'rare', value: 850 }
    ]
  };
  rawSql.prepare(`
    INSERT INTO accounts (username, pass_hash, session_token, is_admin, pending_zen, sales_log_json, character_json, created_at, updated_at)
    VALUES ('veteran', 'deadbeef:deadbeef', '1234567890abcdef1234567890abcdef', 0, 0, '[]', ?, 1000, 1000)
  `).run(JSON.stringify(legacyChar));
  rawSql.close();

  // 2. Open RealmDB -> must auto-upgrade schema and preserve 100% of OldVeteran in slot 0
  const db = new RealmDB({ dataDir: dir, dbFileName: dbFile });
  try {
    const acc = db.getAccount('veteran');
    assert.ok(acc, 'Migrated legacy account must load');
    assert.equal(acc.characters.length, 1);
    assert.equal(acc.character.playerName, 'OldVeteran');
    assert.equal(acc.character.level, 28);
    assert.equal(acc.character.zen, 4200);
    assert.equal(acc.activeCharId, acc.characters[0].charId);
    assert.equal(acc.stash.zen, 0);

    // 3. Create 6 more characters to fill all 7 slots; reject duplicate name and 8th slot!
    const dupName = db.createAccountCharacter('veteran', { playerName: 'oldveteran', classId: 'fe', factionId: 'alliance' });
    assert.equal(dupName.ok, false, 'Duplicate hero name within same account must be rejected');

    const extraClasses = [
      { playerName: 'ElaraElf', classId: 'fe', factionId: 'alliance' },
      { playerName: 'MerlinDW', classId: 'dw', factionId: 'alliance' },
      { playerName: 'KaelenMG', classId: 'mg', factionId: 'legion' },
      { playerName: 'VarkasDL', classId: 'dl', factionId: 'legion' },
      { playerName: 'SeleneSum', classId: 'sum', factionId: 'alliance' },
      { playerName: 'TorinRF', classId: 'rf', factionId: 'legion' }
    ];
    let elfId = null;
    for (const hero of extraClasses) {
      const cRes = db.createAccountCharacter('veteran', hero);
      assert.equal(cRes.ok, true, `Should create ${hero.playerName}`);
      assert.equal(cRes.character.level, 1, 'New slot starts authoritatively at Lv.1');
      if (hero.playerName === 'ElaraElf') elfId = cRes.character.charId;
    }
    assert.equal(db.getAccount('veteran').characters.length, 7);

    const eighth = db.createAccountCharacter('veteran', { playerName: 'EighthHero', classId: 'dk', factionId: 'alliance' });
    assert.equal(eighth.ok, false, '8th character slot must be rejected');
    assert.match(eighth.error, /7/);

    // Leaderboard must show only 1 entry for veteran (OldVeteran Lv.28), not 7 entries
    const lb = db.getLeaderboard(20);
    assert.equal(lb.length, 1);
    assert.equal(lb[0].name, 'OldVeteran');
    assert.equal(lb[0].level, 28);

    // 4. Switch back to OldVeteran (slot 0) and deposit BoE item, Box, Zen & Bless into Shared Stash
    const vetId = db.getAccount('veteran').characters.find(c => c.playerName === 'OldVeteran').charId;
    assert.equal(db.selectCharacter('veteran', vetId).ok, true);

    // BoP must be rejected from Shared Stash
    const bopRes = db.stashTransact('veteran', { action: 'deposit_item', itemUid: 'leg_bop_1' });
    assert.equal(bopRes.ok, false, 'BoP item must be blocked from Shared Stash');

    assert.equal(db.stashTransact('veteran', { action: 'deposit_item', itemUid: 'leg_boe_1' }).ok, true);
    assert.equal(db.stashTransact('veteran', { action: 'deposit_item', itemUid: 'leg_box_1' }).ok, true);
    assert.equal(db.stashTransact('veteran', { action: 'deposit_zen', amount: 1200 }).ok, true);
    assert.equal(db.stashTransact('veteran', { action: 'deposit_jewel', jewelKey: 'bless', qty: 3 }).ok, true);

    // Duplicate deposit attempt must fail
    assert.equal(db.stashTransact('veteran', { action: 'deposit_item', itemUid: 'leg_boe_1' }).ok, false);
    assert.equal(db.stashTransact('veteran', { action: 'deposit_zen', amount: 999999 }).ok, false);

    const afterVetDep = db.getAccount('veteran');
    assert.equal(afterVetDep.character.zen, 3000);
    assert.equal(afterVetDep.character.jewels.bless, 2);
    assert.equal(afterVetDep.stash.zen, 1200);
    assert.equal(afterVetDep.stash.jewels.bless, 3);
    assert.equal(afterVetDep.stash.items.length, 2);

    // 5. Switch to ElaraElf (slot 1) and withdraw OldVeteran's BoE helm, Box, Zen & Bless!
    assert.equal(db.selectCharacter('veteran', elfId).ok, true);
    const elfBefore = db.getAccount('veteran').character;
    const elfStartZen = elfBefore.zen;
    const elfStartBless = elfBefore.jewels.bless;

    assert.equal(db.stashTransact('veteran', { action: 'withdraw_item', itemUid: 'leg_boe_1' }).ok, true);
    assert.equal(db.stashTransact('veteran', { action: 'withdraw_item', itemUid: 'leg_box_1' }).ok, true);
    assert.equal(db.stashTransact('veteran', { action: 'withdraw_zen', amount: 700 }).ok, true);
    assert.equal(db.stashTransact('veteran', { action: 'withdraw_jewel', jewelKey: 'bless', qty: 2 }).ok, true);

    const afterElfWdr = db.getAccount('veteran');
    assert.equal(afterElfWdr.character.playerName, 'ElaraElf');
    assert.equal(afterElfWdr.character.zen, elfStartZen + 700);
    assert.equal(afterElfWdr.character.jewels.bless, elfStartBless + 2);
    assert.ok(afterElfWdr.character.inventory.some(i => i.uid === 'leg_boe_1'));
    assert.ok(afterElfWdr.character.inventory.some(i => i.uid === 'leg_box_1'));
    assert.equal(afterElfWdr.stash.zen, 500);
    assert.equal(afterElfWdr.stash.jewels.bless, 1);
    assert.equal(afterElfWdr.stash.items.length, 0);

    // Verify OldVeteran kept his Lv.28 & remaining 3000 Zen untouched!
    assert.equal(db.selectCharacter('veteran', vetId).ok, true);
    const vetReopened = db.getAccount('veteran').character;
    assert.equal(vetReopened.level, 28);
    assert.equal(vetReopened.zen, 3000);
    assert.equal(vetReopened.inventory.some(i => i.uid === 'leg_boe_1'), false, 'No item duplication across characters');

    // 6. Delete a character -> frees slot without touching Shared Stash
    const delRes = db.deleteAccountCharacter('veteran', elfId);
    assert.equal(delRes.ok, true);
    assert.equal(db.getAccount('veteran').characters.length, 6);
    assert.equal(db.getAccount('veteran').stash.zen, 500);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

