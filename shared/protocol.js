// @ts-check
// Shared WebSocket Protocol Schema & Strict Validator (Client <-> Authoritative Server)
// Single source of truth for all message types and field sanitization.

import { sanitizePlainText, cleanPlayerText } from './escape.js';

export const CLIENT_MSG_TYPES = new Set([
  'auth_register', 'auth_login', 'auth_token', 'auth_guest',
  'char_select', 'char_create', 'char_delete', 'stash_action',
  'move', 'zone_travel', 'cast_vfx', 'mob_hit', 'pvp_hit', 'ally_support',
  'chat', 'save_char', 'eco_action',
  'ah_list', 'ah_post', 'ah_buy', 'ah_cancel', 'ah_history',
  'party_create', 'party_invite', 'party_accept', 'party_leave', 'party_kick',
  'ready_check', 'ready_reply',
  'lfg_list', 'lfg_post', 'lfg_join', 'lfg_leave',
  'guild_create', 'guild_invite', 'guild_accept', 'guild_leave', 'guild_kick', 'guild_rank',
  'guild_chat', 'guild_bank_deposit', 'guild_bank_withdraw', 'guild_info',
  'trade_request', 'trade_accept', 'trade_update', 'trade_lock', 'trade_confirm', 'trade_cancel',
  'trigger_invasion', 'trigger_crywolf', 'trigger_devilsquare', 'trigger_chaoscastle', 'trigger_illusiontemple',
  'trigger_doppelganger', 'trigger_imperialguardian', 'start_mythic',
  'raid_utility', 'mythic_teleport', 'trigger_seasonal_boss',
  'start_abyss', 'abyss_role', 'abyss_leave',
  'admin_cmd', 'ping'
]);

const STASH_ACTIONS = new Set([
  'deposit_item', 'withdraw_item', 'deposit_zen', 'withdraw_zen', 'deposit_jewel', 'withdraw_jewel'
]);

const ECO_ACTIONS = new Set([
  'pickup_drop', 'open_box', 'equip_item', 'unequip_item', 'sell_item', 'sell_common', 'sort_inv',
  'apply_jewel', 'chaos_upgrade', 'chaos_craft', 'apply_harmony', 'apply_pvp380', 'socket_insert', 'fuse_boxes',
  'seal_upgrade', 'seal_exchange',
  'transmog_apply', 'gremory_claim', 'gremory_claim_all', 'harvest_node', 'profession_craft', 'moss_gamble',
  'buy_shop', 'buy_rep', 'honor_buy', 'prestige_reset', 'use_potion',
  'invest_stat', 'auto_stats', 'respec_stats',
  'invest_talent', 'invest_master', 'respec_talents',
  'select_heroic_path', 'invest_apex', 'catalyst_convert', 'prey_start', 'prey_abandon', 'buy_trading_post',
  'quest_accept', 'quest_complete', 'npc_talk', 'discover_stone',
  'tutorial_step', 'tutorial_dismiss', 'equip_title',
  'claim_vault', 'helper_tick', 'phantom_buff',
  'claim_daily_login', 'claim_daily_contract', 'claim_daily_bonus'
]);

const MAX_STR = (v, max = 64) => sanitizePlainText(v, max);
const FINITE = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Validates and sanitizes an incoming client WebSocket message.
 * Returns `{ ok: true, msg }` or `{ ok: false, error }`.
 */
export function validateClientMessage(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Mensaje inválido.' };
  }
  const t = typeof raw.t === 'string' ? raw.t : '';
  if (!CLIENT_MSG_TYPES.has(t)) {
    return { ok: false, error: `Tipo de mensaje no permitido: ${t.slice(0, 24)}` };
  }

  switch (t) {
    case 'auth_register':
    case 'auth_login':
      return {
        ok: true,
        msg: {
          t,
          username: MAX_STR(raw.username, 24),
          password: typeof raw.password === 'string' ? raw.password.slice(0, 72) : '',
          chooseChar: !!raw.chooseChar,
          charId: MAX_STR(raw.charId, 32),
          character: raw.character && typeof raw.character === 'object' ? raw.character : null
        }
      };

    case 'auth_token':
      return {
        ok: true,
        msg: {
          t,
          token: MAX_STR(raw.token, 96),
          resumeLive: !!raw.resumeLive,
          chooseChar: !!raw.chooseChar,
          charId: MAX_STR(raw.charId, 32),
          character: raw.character && typeof raw.character === 'object' ? raw.character : null
        }
      };

    case 'char_select':
      return {
        ok: true,
        msg: {
          t,
          charId: MAX_STR(raw.charId, 32)
        }
      };

    case 'char_create':
      return {
        ok: true,
        msg: {
          t,
          name: cleanPlayerText(raw.name || raw.playerName, 18),
          classId: MAX_STR(raw.classId, 8),
          factionId: MAX_STR(raw.factionId, 16),
          enter: raw.enter !== false
        }
      };

    case 'char_delete':
      return {
        ok: true,
        msg: {
          t,
          charId: MAX_STR(raw.charId, 32)
        }
      };

    case 'stash_action': {
      const action = MAX_STR(raw.action, 24);
      if (!STASH_ACTIONS.has(action)) {
        return { ok: false, error: `Acción de baúl no permitida: ${action}` };
      }
      const jewelKey = MAX_STR(raw.jewelKey, 16);
      if ((action === 'deposit_jewel' || action === 'withdraw_jewel') && !['bless', 'soul', 'chaos', 'life', 'harmony', 'creation', 'guardian'].includes(jewelKey)) {
        return { ok: false, error: `Joya inválida para el baúl: ${jewelKey}` };
      }
      return {
        ok: true,
        msg: {
          t,
          action,
          itemUid: MAX_STR(raw.itemUid, 64),
          jewelKey,
          qty: Math.max(1, Math.min(999, Math.round(FINITE(raw.qty, 1)))),
          amount: Math.max(1, Math.min(50000000, Math.round(FINITE(raw.amount, 0))))
        }
      };
    }

    case 'auth_guest':
      // Guests NEVER supply character stats, level, Zen, or equipment! Only identity choice.
      return {
        ok: true,
        msg: {
          t,
          name: cleanPlayerText(raw.name || raw.character?.playerName, 20),
          classId: MAX_STR(raw.classId || raw.character?.classId, 8),
          factionId: MAX_STR(raw.factionId || raw.character?.factionId, 16),
          resumeLive: !!raw.resumeLive
        }
      };

    case 'move':
      return {
        ok: true,
        msg: {
          t,
          zoneId: MAX_STR(raw.zoneId, 24),
          x: FINITE(raw.x, 0),
          y: FINITE(raw.y, 0),
          z: FINITE(raw.z, 0),
          yaw: FINITE(raw.yaw, 0),
          isMoving: !!raw.isMoving,
          sprinting: !!raw.sprinting,
          attackAnim: Math.max(0, Math.min(2, FINITE(raw.attackAnim, 0))),
          attackStyle: MAX_STR(raw.attackStyle, 16),
          teleportReason: MAX_STR(raw.teleportReason, 16),
          hp: raw.hp !== undefined ? FINITE(raw.hp) : undefined,
          maxHp: raw.maxHp !== undefined ? FINITE(raw.maxHp) : undefined,
          mp: raw.mp !== undefined ? FINITE(raw.mp) : undefined,
          maxMp: raw.maxMp !== undefined ? FINITE(raw.maxMp) : undefined,
          sd: raw.sd !== undefined ? FINITE(raw.sd) : undefined,
          maxSd: raw.maxSd !== undefined ? FINITE(raw.maxSd) : undefined,
          heroTitle: typeof raw.heroTitle === 'string' ? MAX_STR(raw.heroTitle, 28) : undefined,
          level: raw.level !== undefined ? Math.max(1, Math.min(60, Math.round(FINITE(raw.level, 1)))) : undefined,
          masterLevel: raw.masterLevel !== undefined ? Math.max(0, Math.min(40, Math.round(FINITE(raw.masterLevel, 0)))) : undefined,
          wingsTier: raw.wingsTier !== undefined ? Math.max(0, Math.min(4, Math.round(FINITE(raw.wingsTier, 0)))) : undefined,
          wingColor: raw.wingColor === null ? null : (typeof raw.wingColor === 'string' ? MAX_STR(raw.wingColor, 16) : undefined),
          vis: raw.vis && typeof raw.vis === 'object' ? raw.vis : undefined
        }
      };

    case 'mob_hit':
      return {
        ok: true,
        msg: {
          t,
          mobUid: MAX_STR(raw.mobUid, 32),
          skillIdx: Math.max(0, Math.min(5, Math.round(FINITE(raw.skillIdx, 0)))),
          isCombo: !!raw.isCombo,
          isReflect: !!raw.isReflect,
          helperActive: !!raw.helperActive,
          castSeq: Math.max(0, Math.round(FINITE(raw.castSeq, 0))),
          tag: MAX_STR(raw.tag, 20),
          color: MAX_STR(raw.color, 16) || '#f8fafc',
          big: !!raw.big,
          interrupt: !!raw.interrupt,
          taunt: !!raw.taunt,
          threatMult: Math.max(0.25, Math.min(4.0, FINITE(raw.threatMult, 1.0))),
          stun: Math.max(0, Math.min(4.0, FINITE(raw.stun, 0))),
          slow: Math.max(0, Math.min(6.0, FINITE(raw.slow, 0))),
          debuff: raw.debuff === 'sunder' || raw.debuff === 'weakness' ? raw.debuff : null
        }
      };

    case 'pvp_hit':
      return {
        ok: true,
        msg: {
          t,
          targetPlayerId: MAX_STR(raw.targetPlayerId, 32),
          skillIdx: Math.max(0, Math.min(5, Math.round(FINITE(raw.skillIdx, 0)))),
          isCombo: !!raw.isCombo,
          castSeq: Math.max(0, Math.round(FINITE(raw.castSeq, 0))),
          skillName: MAX_STR(raw.skillName, 32) || 'Ataque PvP',
          tag: MAX_STR(raw.tag, 20),
          big: !!raw.big,
          stun: Math.max(0, Math.min(2.5, FINITE(raw.stun, 0))),
          bypassSd: !!raw.bypassSd
        }
      };

    case 'cast_vfx':
      return {
        ok: true,
        msg: {
          t,
          kind: MAX_STR(raw.kind, 20) || 'ring',
          x: FINITE(raw.x, 0),
          y: FINITE(raw.y, 0),
          z: FINITE(raw.z, 0),
          color: MAX_STR(raw.color, 16) || '#facc15',
          radius: Math.max(0.5, Math.min(18, FINITE(raw.radius, 5))),
          scale: Math.max(0.2, Math.min(4, FINITE(raw.scale, 0.8))),
          life: Math.max(0.1, Math.min(2.5, FINITE(raw.life, 0.5))),
          skillId: MAX_STR(raw.skillId, 24) || '',
          vfxTag: MAX_STR(raw.vfxTag, 24) || '',
          yaw: FINITE(raw.yaw, 0)
        }
      };

    case 'ally_support':
      return {
        ok: true,
        msg: {
          t,
          healPct: Math.max(0, Math.min(0.45, FINITE(raw.healPct, 0))),
          buff: raw.buff && typeof raw.buff === 'object' ? {
            id: MAX_STR(raw.buff.id, 24),
            name: MAX_STR(raw.buff.name, 32),
            dur: Math.max(3, Math.min(35, FINITE(raw.buff.dur, 15))),
            hpMult: raw.buff.hpMult ? Math.max(1, Math.min(1.4, FINITE(raw.buff.hpMult, 1))) : undefined,
            dmgMult: raw.buff.dmgMult ? Math.max(1, Math.min(1.35, FINITE(raw.buff.dmgMult, 1))) : undefined,
            armorMult: raw.buff.armorMult ? Math.max(1, Math.min(1.35, FINITE(raw.buff.armorMult, 1))) : undefined,
            critFlat: raw.buff.critFlat ? Math.max(0, Math.min(35, FINITE(raw.buff.critFlat, 0))) : undefined,
            dmgTakenMult: raw.buff.dmgTakenMult ? Math.max(0.6, Math.min(1, FINITE(raw.buff.dmgTakenMult, 1))) : undefined,
            reflect: raw.buff.reflect ? Math.max(0, Math.min(0.35, FINITE(raw.buff.reflect, 0))) : undefined,
            spdMult: raw.buff.spdMult ? Math.max(1, Math.min(1.25, FINITE(raw.buff.spdMult, 1))) : undefined,
            hasteFlat: raw.buff.hasteFlat ? Math.max(0, Math.min(20, FINITE(raw.buff.hasteFlat, 0))) : undefined
          } : null
        }
      };

    case 'chat':
      return { ok: true, msg: { t, text: MAX_STR(raw.text, 180) } };

    case 'save_char':
      return {
        ok: true,
        msg: {
          t,
          force: !!raw.force,
          character: raw.character && typeof raw.character === 'object' ? raw.character : null
        }
      };

    case 'eco_action': {
      const action = MAX_STR(raw.action, 28);
      if (!ECO_ACTIONS.has(action)) {
        return { ok: false, error: `Acción de economía no permitida: ${action}` };
      }
      const transmogRaw = raw.transmog && typeof raw.transmog === 'object' ? raw.transmog : null;
      const transmog = transmogRaw ? {
        hideHelm: typeof transmogRaw.hideHelm === 'boolean' ? transmogRaw.hideHelm : undefined,
        helm: transmogRaw.helm === null ? null : (typeof transmogRaw.helm === 'string' ? MAX_STR(transmogRaw.helm, 32) : undefined),
        armor: transmogRaw.armor === null ? null : (typeof transmogRaw.armor === 'string' ? MAX_STR(transmogRaw.armor, 32) : undefined),
        pants: transmogRaw.pants === null ? null : (typeof transmogRaw.pants === 'string' ? MAX_STR(transmogRaw.pants, 32) : undefined),
        gloves: transmogRaw.gloves === null ? null : (typeof transmogRaw.gloves === 'string' ? MAX_STR(transmogRaw.gloves, 32) : undefined),
        boots: transmogRaw.boots === null ? null : (typeof transmogRaw.boots === 'string' ? MAX_STR(transmogRaw.boots, 32) : undefined),
        weapon: transmogRaw.weapon === null ? null : (typeof transmogRaw.weapon === 'string' ? MAX_STR(transmogRaw.weapon, 32) : undefined),
        offhand: transmogRaw.offhand === null ? null : (typeof transmogRaw.offhand === 'string' ? MAX_STR(transmogRaw.offhand, 32) : undefined),
        wings: transmogRaw.wings === null ? null : (typeof transmogRaw.wings === 'string' ? MAX_STR(transmogRaw.wings, 32) : undefined)
      } : null;
      return {
        ok: true,
        msg: {
          t,
          action,
          dropUid: MAX_STR(raw.dropUid, 64),
          itemUid: MAX_STR(raw.itemUid, 64),
          gremoryId: MAX_STR(raw.gremoryId, 64),
          slot: MAX_STR(raw.slot, 16),
          slotIndex: Math.max(0, Math.min(2, Math.round(FINITE(raw.slotIndex, 0)))),
          socketIdx: Math.max(0, Math.min(2, Math.round(FINITE(raw.socketIdx, 0)))),
          sphereKey: MAX_STR(raw.sphereKey, 16),
          jewelKey: MAX_STR(raw.jewelKey, 16),
          useHarmony: !!raw.useHarmony,
          recipeId: MAX_STR(raw.recipeId, 32),
          chestId: MAX_STR(raw.chestId, 24),
          tier: Math.max(1, Math.min(5, Math.round(FINITE(raw.tier, 1)))),
          shopId: MAX_STR(raw.shopId, 32),
          honorId: MAX_STR(raw.honorId, 32),
          rewardId: MAX_STR(raw.rewardId, 32),
          kind: MAX_STR(raw.kind, 12),
          statKey: MAX_STR(raw.statKey, 8),
          amount: Math.max(1, Math.min(500, Math.round(FINITE(raw.amount, 1)))),
          nodeId: MAX_STR(raw.nodeId, 32),
          questId: MAX_STR(raw.questId, 32),
          npcId: MAX_STR(raw.npcId, 32),
          stoneId: MAX_STR(raw.stoneId, 32),
          eventId: MAX_STR(raw.eventId, 24),
          title: MAX_STR(raw.title, 28),
          pathId: MAX_STR(raw.pathId, 32),
          contractId: MAX_STR(raw.contractId, 32),
          zoneId: MAX_STR(raw.zoneId, 24),
          fromTier: MAX_STR(raw.fromTier, 16),
          transmog
        }
      };
    }

    case 'ah_list':
    case 'ah_history':
      return { ok: true, msg: { t } };

    case 'ah_post': {
      const postType = raw.type === 'jewel' ? 'jewel' : 'item';
      const jewelKey = MAX_STR(raw.jewelKey || raw.jewel, 16);
      if (postType === 'jewel' && !['bless', 'soul', 'chaos', 'life', 'harmony'].includes(jewelKey)) {
        return { ok: false, error: `Joya inválida para subasta: ${jewelKey}` };
      }
      return {
        ok: true,
        msg: {
          t,
          type: postType,
          itemUid: MAX_STR(raw.itemUid || raw.item?.uid, 64),
          jewelKey,
          qty: Math.max(1, Math.min(20, Math.round(FINITE(raw.qty, 1)))),
          item: raw.item && typeof raw.item === 'object' ? raw.item : null,
          buyout: Math.max(50, Math.min(5000000, Math.round(FINITE(raw.buyout, 100))))
        }
      };
    }

    case 'ah_buy':
    case 'ah_cancel':
      return { ok: true, msg: { t, id: MAX_STR(raw.id, 64) } };

    case 'party_create':
    case 'party_leave':
      return { ok: true, msg: { t } };

    case 'party_invite':
      return { ok: true, msg: { t, targetId: MAX_STR(raw.targetId, 32), targetName: MAX_STR(raw.targetName, 24) } };

    case 'party_accept':
      return { ok: true, msg: { t, partyId: MAX_STR(raw.partyId, 32) } };

    case 'party_kick':
      return { ok: true, msg: { t, targetId: MAX_STR(raw.targetId, 32) } };

    case 'lfg_list':
    case 'lfg_leave':
      return { ok: true, msg: { t } };

    case 'lfg_post':
      return {
        ok: true,
        msg: {
          t,
          activity: cleanPlayerText(raw.activity, 28) || 'bloodcastle',
          note: cleanPlayerText(raw.note, 72) || '',
          minLv: Math.max(1, Math.min(60, Math.round(FINITE(raw.minLv, 1))))
        }
      };

    case 'lfg_join':
      return { ok: true, msg: { t, listingId: MAX_STR(raw.listingId, 32) } };

    case 'guild_create':
      return { ok: true, msg: { t, name: cleanPlayerText(raw.name, 26), tag: MAX_STR(raw.tag, 5).toUpperCase().replace(/[^A-Z0-9]/g, '') } };

    case 'guild_invite':
      return { ok: true, msg: { t, targetId: MAX_STR(raw.targetId, 32), targetName: MAX_STR(raw.targetName, 24) } };

    case 'guild_accept':
      return { ok: true, msg: { t, guildId: MAX_STR(raw.guildId, 32) } };

    case 'guild_leave':
    case 'guild_info':
      return { ok: true, msg: { t } };

    case 'guild_kick':
      return { ok: true, msg: { t, targetAccount: MAX_STR(raw.targetAccount, 24) } };

    case 'guild_rank':
      return { ok: true, msg: { t, targetAccount: MAX_STR(raw.targetAccount, 24), rank: MAX_STR(raw.rank, 16) } };

    case 'guild_chat':
      return { ok: true, msg: { t, text: MAX_STR(raw.text, 180) } };

    case 'guild_bank_deposit':
    case 'guild_bank_withdraw':
      return { ok: true, msg: { t, amount: Math.max(1, Math.min(5000000, Math.round(FINITE(raw.amount, 0)))) } };

    case 'trade_request':
      return { ok: true, msg: { t, targetId: MAX_STR(raw.targetId, 32), targetName: MAX_STR(raw.targetName, 24) } };

    case 'trade_accept':
      return { ok: true, msg: { t, tradeId: MAX_STR(raw.tradeId, 32) } };

    case 'trade_update':
      return {
        ok: true,
        msg: {
          t,
          zen: Math.max(0, Math.min(5000000, Math.round(FINITE(raw.zen, 0)))),
          itemUids: Array.isArray(raw.itemUids) ? raw.itemUids.slice(0, 6).map(u => MAX_STR(u, 64)).filter(Boolean) : []
        }
      };

    case 'trade_lock':
    case 'trade_confirm':
    case 'trade_cancel':
      return { ok: true, msg: { t } };

    case 'trigger_invasion':
      return { ok: true, msg: { t, zoneId: MAX_STR(raw.zoneId, 24) } };

    case 'trigger_crywolf':
    case 'trigger_devilsquare':
    case 'trigger_chaoscastle':
    case 'trigger_illusiontemple':
    case 'trigger_doppelganger':
    case 'trigger_imperialguardian':
    case 'trigger_seasonal_boss':
      return { ok: true, msg: { t } };

    case 'mythic_teleport':
      return { ok: true, msg: { t, zoneId: MAX_STR(raw.zoneId, 24) } };

    case 'zone_travel':
      return {
        ok: true,
        msg: {
          t,
          zoneId: MAX_STR(raw.zoneId, 24),
          via: MAX_STR(raw.via, 24),
          gateId: MAX_STR(raw.gateId, 48),
          warpId: MAX_STR(raw.warpId, 48)
        }
      };

    case 'ready_check':
      return { ok: true, msg: { t, label: MAX_STR(raw.label, 48) } };

    case 'ping':
      return { ok: true, msg: { t, c: Math.max(0, Math.min(1e15, FINITE(raw.c, 0))) } };

    case 'ready_reply':
      return { ok: true, msg: { t, ready: Boolean(raw.ready) } };

    case 'raid_utility':
      return { ok: true, msg: { t, targetMobUid: MAX_STR(raw.targetMobUid, 32) } };

    case 'start_mythic':
      return {
        ok: true,
        msg: {
          t,
          zoneId: MAX_STR(raw.zoneId, 24),
          level: Math.max(0, Math.min(20, Math.round(FINITE(raw.level, 0))))
        }
      };

    case 'start_abyss':
      return {
        ok: true,
        msg: {
          t,
          tier: Math.max(1, Math.min(11, Math.round(FINITE(raw.tier, 1)))),
          role: ['tank', 'healer', 'dps'].includes(raw.role) ? raw.role : 'healer'
        }
      };

    case 'abyss_role':
      return {
        ok: true,
        msg: {
          t,
          role: ['tank', 'healer', 'dps'].includes(raw.role) ? raw.role : 'healer'
        }
      };

    case 'abyss_leave':
      return { ok: true, msg: { t } };

    case 'admin_cmd':
      return {
        ok: true,
        msg: {
          t,
          cmd: MAX_STR(raw.cmd, 20),
          target: MAX_STR(raw.target, 32),
          arg: MAX_STR(raw.arg, 180)
        }
      };

    default:
      return { ok: false, error: 'Mensaje no soportado.' };
  }
}
