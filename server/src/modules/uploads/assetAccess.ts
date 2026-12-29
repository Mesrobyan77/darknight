import { Types } from 'mongoose'
import { AppError } from '../../lib/errors.js'
import { Design } from '../../models/Design.js'
import { DesignAsset } from '../../models/DesignAsset.js'
import { STAFF_ROLES, type UserRole } from '../../types/enums.js'

interface Caller {
  auth?: { id: string; role: UserRole }
  guestToken?: string
}

/**
 * A picture may be put into a design, or read by its id, only by whoever uploaded it (signed in or
 * not), by whoever already has it in a design of their own, and by staff. An id alone proves nothing.
 */
export async function assertCanUseAssets(req: Caller, ids: string[]): Promise<void> {
  if (!ids.length || (req.auth && STAFF_ROLES.includes(req.auth.role))) return
  const assets = await DesignAsset.find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } })
    .select('ownerId guestToken isPublic')
    .lean()
  const mine = [
    ...(req.auth ? [{ userId: new Types.ObjectId(req.auth.id) }] : []),
    ...(req.guestToken ? [{ guestToken: req.guestToken }] : []),
  ]
  for (const asset of assets) {
    if (asset.isPublic) continue
    if (req.auth && String(asset.ownerId) === req.auth.id) continue
    if (!asset.ownerId && asset.guestToken && asset.guestToken === req.guestToken) continue
    if (mine.length && (await Design.exists({ assets: asset._id, $or: mine }))) continue
    throw new AppError(403, 'PICTURE_NOT_YOURS', 'This picture belongs to someone else. Please upload it again.')
  }
}
