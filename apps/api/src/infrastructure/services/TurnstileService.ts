import { Injectable, Logger } from '@nestjs/common'

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/**
 * Verificación de Cloudflare Turnstile (antispam de las reseñas abiertas, README §35.4).
 *
 * Sin `TURNSTILE_SECRET_KEY` (desarrollo, o mientras el cliente crea la cuenta) no se exige:
 * quedan el límite por IP y el campo trampa. Con la clave, un token ausente o inválido rechaza.
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name)
  private warned = false

  get enabled(): boolean {
    return Boolean(process.env['TURNSTILE_SECRET_KEY'])
  }

  async verify(token: string | undefined, remoteIp?: string): Promise<boolean> {
    const secret = process.env['TURNSTILE_SECRET_KEY']
    if (!secret) {
      if (!this.warned) {
        this.logger.warn('TURNSTILE_SECRET_KEY no configurada — las reseñas se aceptan sin Turnstile')
        this.warned = true
      }
      return true
    }
    if (!token) return false
    try {
      const body = new URLSearchParams({ secret, response: token })
      if (remoteIp) body.set('remoteip', remoteIp)
      const res = await fetch(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(5000) })
      if (!res.ok) return false
      const data = (await res.json()) as { success?: boolean }
      return data.success === true
    } catch (e) {
      this.logger.warn(`[Turnstile] Falló la verificación: ${e}`)
      return false
    }
  }
}
