// PHASE 0 PLACEHOLDER — owned by Arda (feat/data-ai-docs).
// Keep these export names and signatures; the frontend calls them.
// No network, no API keys: every answer is modeled locally.

import type { AssistantReply, SimStoreState, VisionResult } from './types'

const SCAN_DELAY_MS = 1400

export function simulateVisionVerify(fileNameOrPreset: string, zoneName: string): Promise<VisionResult> {
  const occupied = /occupied|people|class-in-session/i.test(fileNameOrPreset)
  const result: VisionResult = occupied
    ? {
        isWasted: false,
        confidence: 0.88,
        detectedDevices: ['Ceiling lights', 'Laptops'],
        estimatedKwh: 0,
        reason: `People detected in ${zoneName}. Energy use looks legitimate.`,
        dataOrigin: 'SIMULATED',
      }
    : {
        isWasted: true,
        confidence: 0.93,
        detectedDevices: ['Ceiling lights (12)', 'Projector', 'Split AC'],
        estimatedKwh: 3.4,
        reason: `No people detected in ${zoneName} while lights, projector and AC are running.`,
        dataOrigin: 'SIMULATED',
      }
  return new Promise((resolve) => setTimeout(() => resolve(result), SCAN_DELAY_MS))
}

function balanceOf(state: SimStoreState): number {
  const userId = state.controls.activeUserId
  return state.ledger.filter((e) => e.userId === userId).reduce((sum, e) => sum + e.deltaPoints, 0)
}

export function simulateRagAssistant(question: string, state: SimStoreState): AssistantReply {
  const q = question.toLowerCase()

  if (q.includes('waste') || q.includes('highest')) {
    const ranked = [...state.zones].sort(
      (a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw),
    )
    const top = ranked[0]
    if (!top) return { answer: 'No campus blocks are loaded yet.', supportingMetrics: {}, dataOrigin: 'SIMULATED' }
    const excess = +(top.currentKw - top.baselineKw).toFixed(1)
    return {
      answer: `${top.name} is wasting the most right now: ${excess} kW above its baseline. A report there earns the most points.`,
      supportingMetrics: { zone: top.code, currentKw: top.currentKw, baselineKw: top.baselineKw, excessKw: excess },
      dataOrigin: 'SIMULATED',
    }
  }

  if (q.includes('afford') || q.includes('full meal')) {
    const balance = balanceOf(state)
    const cheapest = [...state.venues].sort((a, b) => a.avgPriceTry - b.avgPriceTry)[0]
    if (!cheapest) return { answer: 'No venues are loaded yet.', supportingMetrics: {}, dataOrigin: 'SIMULATED' }
    const needed = cheapest.avgPriceTry * 20
    const answer =
      balance >= needed
        ? `Yes. You have ${balance} CIU and a full meal at ${cheapest.name} costs ${needed} CIU.`
        : `Not yet. You have ${balance} CIU; a full meal at ${cheapest.name} needs ${needed} CIU. An Instant Discount works from 250 CIU.`
    return {
      answer,
      supportingMetrics: { balanceCiu: balance, venue: cheapest.name, fullMealCiu: needed },
      dataOrigin: 'SIMULATED',
    }
  }

  if (q.includes('break') || q.includes('3 min')) {
    return {
      answer:
        'Under 5 minutes the photo step is skipped and points drop to 0.75x. Far venues like Lake View lock, and you are routed to the nearest Faculty Canteens.',
      supportingMetrics: { thresholdMinutes: 5, quickMultiplier: 0.75 },
      dataOrigin: 'SIMULATED',
    }
  }

  return {
    answer: 'Try asking about the highest-waste block, whether you can afford a full meal, or how a short break changes things.',
    supportingMetrics: {},
    dataOrigin: 'SIMULATED',
  }
}
