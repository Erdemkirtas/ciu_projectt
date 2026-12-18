// Owned by Arda (feat/data-ai-docs).
// Keep exported function names and signatures; the frontend calls them directly.
// 100% browser-local simulated AI — zero network calls, zero API keys, tagged [SIMULATED].

import { SIM_CONFIG } from './config'
import type { AssistantReply, SimStoreState, Venue, VisionResult, Zone } from './types'

const SCAN_DELAY_MS = 500
const QUICK_BREAK_MAX_WALK_MINUTES = 3

export function simulateVisionVerify(fileNameOrPreset: string, zoneName: string): Promise<VisionResult> {
  const occupied = /occupied|people|class-in-session|students/i.test(fileNameOrPreset)
  const result: VisionResult = occupied
    ? {
        isWasted: false,
        confidence: 0.91,
        detectedDevices: ['Overhead LEDs', 'Student Laptops', 'Projector'],
        estimatedKwh: 0,
        reason: `[SIMULATED] Active occupancy detected in ${zoneName}. Energy load appears legitimate.`,
        dataOrigin: 'SIMULATED',
      }
    : {
        isWasted: true,
        confidence: 0.94,
        detectedDevices: ['Split AC', 'Ceiling Projector', 'Overhead LEDs'],
        estimatedKwh: 3.2,
        reason: `[SIMULATED] No occupancy detected in ${zoneName} while Split AC, ceiling projector, and overhead LEDs are running idle.`,
        dataOrigin: 'SIMULATED',
      }

  return new Promise((resolve) => setTimeout(() => resolve(result), SCAN_DELAY_MS))
}

function getLiveBalance(state: SimStoreState): number {
  const activeUserId = state.controls.activeUserId
  return state.ledger
    .filter((entry) => entry.userId === activeUserId)
    .reduce((sum, entry) => sum + entry.deltaPoints, 0)
}

function formatHour(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24
  const hh = Math.floor(normalized)
  const mm = Math.round((normalized - hh) * 60)
  const finalHour = mm === 60 ? (hh + 1) % 24 : hh
  const finalMinute = mm === 60 ? 0 : mm
  return `${String(finalHour).padStart(2, '0')}:${String(finalMinute).padStart(2, '0')}`
}

function inTimeWindow(hour: number, [start, end]: [number, number]): boolean {
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end
}

function isVenueOpenAt(venue: Venue, hour: number): boolean {
  if (venue.overnight || venue.closeHour < venue.openHour) {
    return inTimeWindow(hour, [venue.openHour, venue.closeHour])
  }
  return hour >= venue.openHour && hour < venue.closeHour
}

function isVenueRescueAt(venue: Venue, hour: number): boolean {
  return (venue.rescueWindows ?? []).some((windowRange) => inTimeWindow(hour, windowRange))
}

function isVenueReachable(venue: Venue, breakMinutes: number): boolean {
  if (breakMinutes < SIM_CONFIG.quickModeThresholdMinutes) {
    return venue.walkMinutes <= QUICK_BREAK_MAX_WALK_MINUTES
  }
  return venue.walkMinutes <= breakMinutes
}

function findHighestWasteRedZone(zones: Zone[]): Zone | undefined {
  const reportable = zones.filter((zone) => !zone.isPrivateDormRoom)
  const redZones = reportable
    .filter((zone) => zone.status === 'RED')
    .sort((a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw))
  if (redZones.length > 0) return redZones[0]

  return [...reportable]
    .filter((zone) => zone.currentKw > zone.baselineKw)
    .sort((a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw))[0]
}

export function simulateRagAssistant(question: string, state: SimStoreState): AssistantReply {
  const q = question.toLowerCase()
  const { activeUserId, simulatedHour, breakMinutes, campusState } = state.controls
  const activeUser = state.users.find((u) => u.id === activeUserId)
  const liveBalance = getLiveBalance(state)
  const campusMultiplier = SIM_CONFIG.campusStates[campusState]
  const isQuickMode = breakMinutes < SIM_CONFIG.quickModeThresholdMinutes
  const effectiveMultiplier = +(
    campusMultiplier * (isQuickMode ? SIM_CONFIG.quickModeMultiplier : 1)
  ).toFixed(2)
  const timeLabel = formatHour(simulatedHour)

  const openVenues = state.venues.filter((v) => isVenueOpenAt(v, simulatedHour))
  const reachableOpenVenues = openVenues.filter((v) => isVenueReachable(v, breakMinutes))
  const rescueVenues = openVenues.filter((v) => isVenueRescueAt(v, simulatedHour))
  const topRedZone = findHighestWasteRedZone(state.zones)

  if (
    q.includes('waste') ||
    q.includes('highest') ||
    q.includes('red') ||
    q.includes('zone') ||
    q.includes('block') ||
    q.includes('lab') ||
    q.includes('report')
  ) {
    if (!topRedZone) {
      return {
        answer: `[SIMULATED] All reportable campus zones are currently within baseline targets. Your live balance is ${liveBalance} CIU under ${campusState} (${campusMultiplier}x).`,
        supportingMetrics: {
          liveBalanceCiu: liveBalance,
          campusState,
          campusMultiplier,
          simulatedTime: timeLabel,
        },
        dataOrigin: 'SIMULATED',
      }
    }

    const excessKw = +(topRedZone.currentKw - topRedZone.baselineKw).toFixed(1)
    const bmsMode = topRedZone.hasSmartBms ? 'Smart BMS auto soft-shutdown' : 'Staff Fallback verification'
    const basePoints = isQuickMode ? SIM_CONFIG.basePoints.facultySignal : SIM_CONFIG.basePoints.facultyEmptyRoom
    const estPoints = Math.round(basePoints * effectiveMultiplier)

    return {
      answer: `[SIMULATED] ${topRedZone.name} (${topRedZone.code}) currently shows the highest waste at ${excessKw} kW above baseline (${topRedZone.currentKw} kW vs ${topRedZone.baselineKw} kW). Reporting it now (${bmsMode}) earns ~${estPoints} CIU at ${effectiveMultiplier}x (${campusState}).`,
      supportingMetrics: {
        zoneCode: topRedZone.code,
        zoneStatus: topRedZone.status,
        excessKw,
        currentKw: topRedZone.currentKw,
        baselineKw: topRedZone.baselineKw,
        estimatedPointsCiu: estPoints,
        effectiveMultiplier,
      },
      dataOrigin: 'SIMULATED',
    }
  }

  if (
    q.includes('afford') ||
    q.includes('full meal') ||
    q.includes('balance') ||
    q.includes('point') ||
    q.includes('discount') ||
    q.includes('redeem') ||
    q.includes('ciu') ||
    q.includes('wallet')
  ) {
    const candidateVenues = reachableOpenVenues.length > 0 ? reachableOpenVenues : openVenues
    const cheapest = [...candidateVenues].sort((a, b) => a.avgPriceTry - b.avgPriceTry)[0] ?? state.venues[0]
    if (!cheapest) {
      return {
        answer: `[SIMULATED] No CIU dining venues are loaded yet. Your live balance is ${liveBalance} CIU.`,
        supportingMetrics: { liveBalanceCiu: liveBalance },
        dataOrigin: 'SIMULATED',
      }
    }

    const fullMealCostCiu = cheapest.avgPriceTry * SIM_CONFIG.fullMealRateCiuPerTry
    const lakeView = state.venues.find((v) => v.name.toLowerCase().includes('lake view'))
    const lakeViewCiu = lakeView ? lakeView.avgPriceTry * SIM_CONFIG.fullMealRateCiuPerTry : fullMealCostCiu
    const maxDiscountTry = Math.min(
      SIM_CONFIG.discountMaxCiu / SIM_CONFIG.discountRateCiuPerTry,
      Math.floor((cheapest.avgPriceTry * SIM_CONFIG.discountMaxPercent) / 100),
    )

    const answer =
      liveBalance >= fullMealCostCiu
        ? `[SIMULATED] Yes. ${activeUser?.anonymousHash ?? activeUserId} has a live balance of ${liveBalance} CIU. At ${timeLabel} (${breakMinutes}m break), a Full Meal at ${cheapest.name} (${cheapest.avgPriceTry} TRY) costs ${fullMealCostCiu} CIU (max ${SIM_CONFIG.fullMealMonthlyLimit}/month). Instant Discounts also run from ${SIM_CONFIG.discountMinCiu} CIU (${SIM_CONFIG.discountRateCiuPerTry} CIU/TRY, ${SIM_CONFIG.discountMaxPercent}% cap).`
        : `[SIMULATED] Not yet for a Full Meal. ${activeUser?.anonymousHash ?? activeUserId} currently holds ${liveBalance} CIU, while a Full Meal at ${cheapest.name} (${cheapest.avgPriceTry} TRY) requires ${fullMealCostCiu} CIU${lakeView ? ` and Lake View requires ${lakeViewCiu} CIU` : ''}. You can still claim an Instant Discount starting at ${SIM_CONFIG.discountMinCiu} CIU (up to ${maxDiscountTry} TRY off at ${cheapest.name}).`

    return {
      answer,
      supportingMetrics: {
        anonymousId: activeUser?.anonymousHash ?? activeUserId,
        liveBalanceCiu: liveBalance,
        nearestVenue: cheapest.name,
        fullMealRequiredCiu: fullMealCostCiu,
        minDiscountCiu: SIM_CONFIG.discountMinCiu,
        openReachableVenues: reachableOpenVenues.length,
      },
      dataOrigin: 'SIMULATED',
    }
  }

  if (
    q.includes('break') ||
    q.includes('min') ||
    q.includes('walk') ||
    q.includes('venue') ||
    q.includes('open') ||
    q.includes('canteen') ||
    q.includes('rescue') ||
    q.includes('eat') ||
    q.includes('food') ||
    q.includes('time') ||
    q.includes('hour')
  ) {
    const reachableNames =
      reachableOpenVenues.length > 0 ? reachableOpenVenues.map((v) => v.name).join(', ') : 'none within walking time'
    const rescueNames =
      rescueVenues.length > 0 ? rescueVenues.map((v) => v.name).join(', ') : 'none active at this hour'

    const answer = isQuickMode
      ? `[SIMULATED] At ${timeLabel} with a ${breakMinutes}-minute break (< ${SIM_CONFIG.quickModeThresholdMinutes} min), Quick Mode is active: the photo verification step is skipped, points scale by ${SIM_CONFIG.quickModeMultiplier}x (combined ${effectiveMultiplier}x in ${campusState}), and far venues like Lake View (6m walk) lock. Reachable open venues (${reachableOpenVenues.length}/${openVenues.length} open): ${reachableNames}. Green Rescue active now: ${rescueNames}.`
      : `[SIMULATED] At ${timeLabel} with a ${breakMinutes}-minute break, Full Mode (${effectiveMultiplier}x in ${campusState}) is active. ${reachableOpenVenues.length} of ${openVenues.length} open venues are reachable: ${reachableNames}. Green Rescue active now: ${rescueNames}.`

    return {
      answer,
      supportingMetrics: {
        simulatedTime: timeLabel,
        breakMinutes,
        quickModeActive: isQuickMode ? 'YES (0.75x)' : 'NO (1.0x)',
        openVenuesCount: openVenues.length,
        reachableOpenCount: reachableOpenVenues.length,
        rescueActiveCount: rescueVenues.length,
        effectiveMultiplier,
      },
      dataOrigin: 'SIMULATED',
    }
  }

  if (
    q.includes('dorm') ||
    q.includes('monthly') ||
    q.includes('pool') ||
    q.includes('privacy') ||
    q.includes('private') ||
    q.includes('room') ||
    q.includes('bufavento') ||
    q.includes('hilarion') ||
    q.includes('kantara') ||
    q.includes('soli')
  ) {
    const underLimit = state.dormReadings.filter((r) => r.eligibility === 'UNDER_LIMIT')
    const overLimit = state.dormReadings.filter((r) => r.eligibility === 'OVER_LIMIT')
    const disqualified = state.dormReadings.filter((r) => r.eligibility === 'DISQUALIFIED_BELOW_MIN_KWH')
    const bestDorm = [...underLimit].sort((a, b) => a.perPersonKwh - b.perPersonKwh)[0]

    return {
      answer: `[SIMULATED] Monthly dorm policy caps usage at ${SIM_CONFIG.dormMonthlyPolicy.perPersonLimitKwh} kWh/student with a ${SIM_CONFIG.dormMonthlyPolicy.minActiveKwhFloor} kWh active floor. Currently ${underLimit.length} dorms qualify (${underLimit.map((d) => d.dormName).join(', ')}), ${overLimit.length} is over limit, and ${disqualified.length} is disqualified below the active floor. ${bestDorm ? `${bestDorm.dormName} leads at ${bestDorm.perPersonKwh} kWh/student for the ${SIM_CONFIG.dormMonthlyPolicy.monthlyBonusPool} CIU bonus pool.` : ''} Private dorm rooms (such as DRM-SOL-R302) are strictly blocked from peer reporting.`,
      supportingMetrics: {
        eligibleDorms: underLimit.length,
        overLimitDorms: overLimit.length,
        disqualifiedDorms: disqualified.length,
        perPersonLimitKwh: SIM_CONFIG.dormMonthlyPolicy.perPersonLimitKwh,
        dormRewardPoolCiu: SIM_CONFIG.dormMonthlyPolicy.dormRewardPool,
        monthlyBonusPoolCiu: SIM_CONFIG.dormMonthlyPolicy.monthlyBonusPool,
      },
      dataOrigin: 'SIMULATED',
    }
  }

  if (
    q.includes('multiplier') ||
    q.includes('peak') ||
    q.includes('exam') ||
    q.includes('holiday') ||
    q.includes('tariff') ||
    q.includes('co2') ||
    q.includes('escrow') ||
    q.includes('surplus') ||
    q.includes('simulated')
  ) {
    return {
      answer: `[SIMULATED] Campus state is ${campusState} (${campusMultiplier}x multiplier, effective ${effectiveMultiplier}x with a ${breakMinutes}m break). Modeled tariff is ${SIM_CONFIG.tariffTryPerKwh.toFixed(2)} TRY/kWh and CO2 factor is ${SIM_CONFIG.co2KgPerKwh} kg/kWh, with a ${Math.round(SIM_CONFIG.escrowMaxPayoutRatio * 100)}% max escrow payout cap guaranteeing positive university net surplus.`,
      supportingMetrics: {
        campusState,
        campusMultiplier,
        effectiveMultiplier,
        tariffTryPerKwh: SIM_CONFIG.tariffTryPerKwh,
        co2KgPerKwh: SIM_CONFIG.co2KgPerKwh,
        escrowCapPercent: Math.round(SIM_CONFIG.escrowMaxPayoutRatio * 100),
      },
      dataOrigin: 'SIMULATED',
    }
  }

  return {
    answer: `[SIMULATED] Live snapshot at ${timeLabel} (${campusState}, ${campusMultiplier}x): ${activeUser?.anonymousHash ?? activeUserId} holds ${liveBalance} CIU, ${openVenues.length} venues are open (${reachableOpenVenues.length} reachable in a ${breakMinutes}m break), and ${topRedZone ? `${topRedZone.code} is the top RED zone (+${(topRedZone.currentKw - topRedZone.baselineKw).toFixed(1)} kW)` : 'no RED zones remain'}. Ask about the highest-waste block, meal affordability, break-time routing, or dorm pools.`,
    supportingMetrics: {
      liveBalanceCiu: liveBalance,
      simulatedTime: timeLabel,
      breakMinutes,
      openVenuesCount: openVenues.length,
      reachableOpenCount: reachableOpenVenues.length,
      topRedZone: topRedZone?.code ?? 'NONE',
      effectiveMultiplier,
    },
    dataOrigin: 'SIMULATED',
  }
}
