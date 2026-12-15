import { config } from '../../config.js'
import { q } from '../supa.js'

// Only user-confirmed, bounded values. Never interpolate free-form instructions into the look.
export const styles = {
  business: ['비즈니스 호텔', 'Business hotel'],
  quiet: ['조용한 숙소', 'Quiet room'],
  station: ['역 근처', 'Near a station'],
  budget: ['가성비 우선', 'Budget-friendly'],
  kitchen: ['취사 가능', 'Kitchen available'],
}

export async function lodgingOf(uid) {
  const [row] = await q('select style from pro_lodging_preferences where tenant_id=$1 and user_id=$2', [config.tenantId,uid])
    .catch(e => { if (e.code !== '42P01') throw e; return [] })
  return row?.style || null
}

export async function saveLodging(uid, style) {
  if (style !== null && (typeof style !== 'string' || !Object.hasOwn(styles, style))) {
    throw Object.assign(new Error('Invalid lodging style'), { status: 400 })
  }
  const key = [config.tenantId,uid]
  if (style === null) await q('delete from pro_lodging_preferences where tenant_id=$1 and user_id=$2', key)
  else await q(`insert into pro_lodging_preferences(tenant_id,user_id,style) values ($1,$2,$3)
    on conflict(tenant_id,user_id) do update set style=excluded.style`, [...key,style])
  return { style }
}
