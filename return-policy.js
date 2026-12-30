export const reasons = ['Changed my mind', 'Wrong model', 'Damaged', 'Not working']
export const requiresInspection = (reason) => ['Damaged', 'Not working'].includes(reason)
export const declineReasons = ['Item not received', 'Different device returned', 'Missing parts']
export const outcomes = {
  Restocked: 'Received · back in stock',
  Inspection: 'Received · set aside for inspection',
  Declined: 'Declined',
  Withdrawn: 'Withdrawn',
  Requested: 'Awaiting drop-off',
}
