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
