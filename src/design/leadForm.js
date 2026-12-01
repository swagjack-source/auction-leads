import { calculateDeal } from '../lib/scoring'

// Same as Pipeline's enrichLead: attach the live score so LeadModal opens
// with the numbers filled in.
export function enrichLeadForModal(lead) {
  if (lead?.square_footage && lead.density && lead.item_quality_score && lead.job_type) {
    const score = calculateDeal({
      sqft: Number(lead.square_footage), density: lead.density,
      itemQuality: Number(lead.item_quality_score), jobType: lead.job_type, zipCode: lead.zip_code,
    })
    return { ...lead, deal_score: score.dealScore, _scoreDetails: score }
  }
  return lead
}
