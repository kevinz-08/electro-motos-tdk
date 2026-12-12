'use client'

/**
 * "Deja una reseña de este producto" (README §35.4). Cualquier persona puede publicar:
 * estrellas 1–5, nombre, correo (privado), comentario y una sola foto opcional.
 *
 * Se envía como multipart a `POST /reviews` (NestJS), o a `POST /kit-reviews` si recibe `kitId`
 * (reseña de un kit o combo). El servidor vuelve a validar todo
 * (SubmitProductReview), comprueba el tipo real de la imagen y revalida la caché; aquí
 * se valida solo para dar avisos rápidos. Tras publicar, `router.refresh()` trae la reseña.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, Loader2, PenLine, Star, X } from 'lucide-react'
import {
  REVIEW_AUTHOR_MAX_LENGTH,
  REVIEW_AUTHOR_MIN_LENGTH,
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_COMMENT_MIN_LENGTH,
  REVIEW_IMAGE_MAX_BYTES,
  REVIEW_IMAGE_MIME_TYPES,
  isValidReviewEmail,
} from '@h2r/domain'
import { apiClient } from '@/lib/api-client'
import { TurnstileWidget, TURNSTILE_SITE_KEY } from './TurnstileWidget'

const RATING_LABELS = ['', 'Muy malo', 'Malo', 'Regular', 'Bueno', 'Excelente'] as const

const UPLOAD_PROBLEM = 'Estamos teniendo problemas subiendo tu reseña, intenta nuevamente.'

/**
 * Mensaje para el cliente según la respuesta del API. Solo se muestran tal cual los errores
 * del dominio (404/422: "ya dejaste una reseña con ese correo", etc.), redactados en español.
 * Red caída (status 0, p. ej. "Load failed" en Safari), errores del servidor y los 400 de la
 * validación automática de NestJS (en inglés) → mensaje genérico.
 */
function submitErrorMessage(status: number, error: string): string {
  if (status === 429) return 'Enviaste varias reseñas seguidas. Intenta de nuevo en unos minutos.'
  if (status === 413) return 'La foto es muy pesada. Elige una de máximo 5 MB.'
  if (status === 403) return 'No pudimos verificar el envío. Recarga la página e intenta nuevamente.'
  if ((status === 404 || status === 422) && typeof error === 'string' && error) return error
  return UPLOAD_PROBLEM
}

const INPUT ='w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100'

export function PublicReviewForm({
  productId,
  kitId,
  noun = 'producto',
  productName,
  isFirst,
}: {
  /** Reseña de un producto. Ignorado si hay `kitId`. */
  productId?: string
  /** Reseña de un kit o combo. */
  kitId?: string
  /** Cómo llamar a lo reseñado en los textos: 'producto' | 'kit' | 'combo'. */
  noun?: 'producto' | 'kit' | 'combo'
  productName: string
  isFirst: boolean
}) {
  const router = useRouter()
  const ids = useId()
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [comment, setComment] = useState('')
  const [website, setWebsite] = useState('') // campo trampa
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [turnstileReset, setTurnstileReset] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const pickImage = (file: File | undefined) => {
    setError(null)
    if (!file) return
    if (!(REVIEW_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
      setError('La foto debe ser JPG, PNG o WEBP')
      return
    }
    if (file.size > REVIEW_IMAGE_MAX_BYTES) {
      setError('La foto supera el máximo de 5 MB')
      return
    }
    setImage(file)
    setPreview(URL.createObjectURL(file))
  }

  const removeImage = () => {
    setImage(null)
    setPreview(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (rating < 1) return setError('Elige de 1 a 5 estrellas')
    if (name.trim().length < REVIEW_AUTHOR_MIN_LENGTH) return setError('Escribe tu nombre')
    if (!isValidReviewEmail(email.trim().toLowerCase())) return setError('Ingresa un correo electrónico válido')
    if (comment.trim().length < REVIEW_COMMENT_MIN_LENGTH) {
      return setError(`Cuéntanos un poco más (mínimo ${REVIEW_COMMENT_MIN_LENGTH} caracteres)`)
    }
    if (TURNSTILE_SITE_KEY && !token) return setError('Espera a que termine la verificación de seguridad')

    const fd = new FormData()
    if (kitId) fd.append('kitId', kitId)
    else fd.append('productId', productId ?? '')
    fd.append('rating', String(rating))
    fd.append('name', name.trim())
    fd.append('email', email.trim().toLowerCase())
    fd.append('comment', comment.trim())
    if (website) fd.append('website', website)
    if (token) fd.append('turnstileToken', token)
    if (image) fd.append('image', image)

    setSending(true)
    const res = await apiClient().postForm<{ id: string }>(kitId ? '/kit-reviews' : '/reviews', fd)
    setSending(false)
    setTurnstileReset((n) => n + 1)
    if (!res.ok) {
      setError(submitErrorMessage(res.status, res.error))
      return
    }
    setDone(true)
    router.refresh()
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800" role="status">
        <p className="font-bold">¡Gracias por tu reseña!</p>
        <p className="mt-1">Ya está publicada y ayuda a otros clientes a decidir.</p>
      </div>
    )
  }

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-bold text-gray-900">Deja una reseña de este {noun}</p>
          <p className="mt-0.5 text-sm text-gray-500">
            {isFirst ? `Sé el primero en opinar sobre este ${noun}.` : 'Cuéntale a otros clientes cómo te fue.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-sm font-bold text-white hover:bg-gray-800"
        >
          <PenLine className="w-4 h-4" aria-hidden="true" />
          Escribir reseña
        </button>
      </div>
    )
  }

  const shown = hover || rating

  return (
    <form onSubmit={handleSubmit} noValidate className="relative rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Deja una reseña de este {noun}</h3>
          <p className="mt-0.5 text-sm text-gray-500 line-clamp-1">{productName}</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar formulario" className="text-gray-400 hover:text-gray-700">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Estrellas */}
      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-gray-700">Tu calificación *</legend>
        <div className="mt-1.5 flex items-center gap-3">
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
                <input
                  type="radio"
                  name={`${ids}-rating`}
                  value={n}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                  className="sr-only peer"
                />
                <Star
                  aria-hidden="true"
                  className={`w-8 h-8 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-sky-400 rounded ${
                    n <= shown ? 'fill-amber-400 text-amber-400' : 'fill-gray-200 text-gray-200'
                  }`}
                />
                <span className="sr-only">{n} {n === 1 ? 'estrella' : 'estrellas'}</span>
              </label>
            ))}
          </div>
          {shown > 0 && <span className="text-sm font-medium text-gray-600">{RATING_LABELS[shown]}</span>}
        </div>
      </fieldset>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${ids}-name`} className="text-sm font-medium text-gray-700">Nombre *</label>
          <input
            id={`${ids}-name`}
            type="text"
            autoComplete="name"
            maxLength={REVIEW_AUTHOR_MAX_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Carlos Pérez"
            className={`${INPUT} mt-1`}
          />
          <p className="mt-1 text-xs text-gray-400">Se publica como &ldquo;Carlos P.&rdquo;</p>
        </div>
        <div>
          <label htmlFor={`${ids}-email`} className="text-sm font-medium text-gray-700">Correo *</label>
          <input
            id={`${ids}-email`}
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tucorreo@ejemplo.com"
            className={`${INPUT} mt-1`}
          />
          <p className="mt-1 text-xs text-gray-400">No se publica.</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between">
          <label htmlFor={`${ids}-comment`} className="text-sm font-medium text-gray-700">Tu reseña *</label>
          <span className={`text-xs ${comment.length > REVIEW_COMMENT_MAX_LENGTH - 30 ? 'text-amber-600' : 'text-gray-400'}`}>
            {comment.length}/{REVIEW_COMMENT_MAX_LENGTH}
          </span>
        </div>
        <textarea
          id={`${ids}-comment`}
          rows={4}
          maxLength={REVIEW_COMMENT_MAX_LENGTH}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={`¿Cómo te fue con el ${noun}? ¿Te sirvió para tu moto?`}
          className={`${INPUT} mt-1 resize-none`}
        />
      </div>

      {/* Foto: una sola */}
      <div className="mt-4">
        <p className="text-sm font-medium text-gray-700">Foto <span className="font-normal text-gray-400">(opcional, solo una)</span></p>
        {preview ? (
          <div className="mt-2 flex items-center gap-3">
            <div className="relative h-20 w-20 overflow-hidden rounded-lg border border-gray-200">
              {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) */}
              <img src={preview} alt="Vista previa de la foto" className="h-full w-full object-cover" />
            </div>
            <button type="button" onClick={removeImage} className="text-sm font-medium text-red-600 hover:text-red-700">
              Quitar foto
            </button>
          </div>
        ) : (
          <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 px-4 py-4 text-sm text-gray-500 hover:border-sky-400 hover:text-sky-600">
            <ImagePlus className="w-5 h-5" aria-hidden="true" />
            Subir una foto (JPG, PNG o WEBP · máx. 5 MB)
            <input
              ref={fileRef}
              type="file"
              accept={REVIEW_IMAGE_MIME_TYPES.join(',')}
              className="sr-only"
              onChange={(e) => pickImage(e.target.files?.[0])}
            />
          </label>
        )}
      </div>

      {/* Campo trampa: invisible para personas, los bots lo llenan. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${ids}-website`}>No llenar este campo</label>
        <input id={`${ids}-website`} type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <div className="mt-4">
        <TurnstileWidget onToken={setToken} resetKey={turnstileReset} />
      </div>

      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-gray-400">Tu reseña se publica de inmediato.</p>
        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-400 px-5 py-3 text-sm font-bold text-black hover:bg-sky-500 hover:text-white disabled:opacity-60"
        >
          {sending && <Loader2 className="w-4 h-4 animate-spin" />}
          {sending ? 'Publicando…' : 'Publicar reseña'}
        </button>
      </div>
    </form>
  )
}
