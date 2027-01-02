import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Copy, Eye, ImagePlus, Pencil, Search, Trash2, Upload, X } from 'lucide-react'
import { api, getApiError, resolveAssetUrl } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { QuestionImage } from '../../lib/types'
import { cn, formatDateTime } from '../../lib/utils'
import { Alert, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader } from '../../components/ui'

interface PendingUpload {
  key: string
  file: File
  questionId: string
}

interface UploadResult {
  fileName: string
  questionId: string
  ok: boolean
  message: string
}

function deriveQuestionId(fileName: string) {
  const dot = fileName.lastIndexOf('.')
  return (dot > 0 ? fileName.slice(0, dot) : fileName).trim()
}

async function copyToClipboard(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = value
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

export default function AdminQuestionImagesPage() {
  const toast = useToast()
  const qc = useQueryClient()
  const { can } = useAuth()
  const canManage = can('QUESTION_MANAGE')
  const canView = canManage || can('TEST_MANAGE')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<PendingUpload[]>([])
  const [results, setResults] = useState<UploadResult[]>([])
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [previewImage, setPreviewImage] = useState<QuestionImage | null>(null)
  const [editImage, setEditImage] = useState<QuestionImage | null>(null)
  const [editQuestionId, setEditQuestionId] = useState('')
  const [editFile, setEditFile] = useState<File | null>(null)
  const [editError, setEditError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<QuestionImage | null>(null)

  const imagesQuery = useQuery({
    queryKey: ['admin-question-images'],
    queryFn: async () => (await api.get<QuestionImage[]>('/admin/question-images')).data,
    enabled: canView,
  })

  const images = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = imagesQuery.data || []
    if (!q) return list
    return list.filter((image) => image.questionId.toLowerCase().includes(q))
  }, [imagesQuery.data, search])

  const replaceMutation = useMutation({
    mutationFn: async () => {
      if (!editImage) throw new Error('No image selected.')
      if (!editFile) throw new Error('Choose a new image file.')
      const questionId = editQuestionId.trim()
      if (!questionId) throw new Error('Enter a question ID.')
      const form = new FormData()
      form.append('file', editFile)
      return (await api.put<QuestionImage>(`/admin/question-images/${editImage.id}`, form, {
        params: { questionId },
        headers: { 'Content-Type': 'multipart/form-data' },
      })).data
    },
    onSuccess: (image) => {
      toast.success('Question image updated', `${image.questionId} now uses the new image.`)
      setEditImage(null)
      setEditFile(null)
      setEditError('')
      qc.invalidateQueries({ queryKey: ['admin-question-images'] })
    },
    onError: (err) => setEditError(getApiError(err).message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/question-images/${id}`),
    onSuccess: () => {
      toast.success('Question image deleted')
      setDeleteTarget(null)
      qc.invalidateQueries({ queryKey: ['admin-question-images'] })
    },
    onError: (err) => toast.error('Could not delete image', getApiError(err).message),
  })

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const picked: PendingUpload[] = []
    for (const file of Array.from(files)) {
      picked.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        questionId: deriveQuestionId(file.name),
      })
    }
    setPending((prev) => [...prev, ...picked])
  }

  const uploadAll = async () => {
    if (pending.length === 0) return
    setUploading(true)
    const batch = [...pending]
    setPending([])
    const outcome: UploadResult[] = []
    for (const item of batch) {
      const questionId = item.questionId.trim()
      if (!questionId) {
        outcome.push({ fileName: item.file.name, questionId: '', ok: false, message: 'Question ID is required.' })
        continue
      }
      try {
        const form = new FormData()
        form.append('file', item.file)
        const created = (await api.post<QuestionImage>('/admin/question-images', form, {
          params: { questionId },
          headers: { 'Content-Type': 'multipart/form-data' },
        })).data
        outcome.push({ fileName: item.file.name, questionId: created.questionId, ok: true, message: 'Image uploaded and linked.' })
      } catch (err) {
        outcome.push({ fileName: item.file.name, questionId, ok: false, message: getApiError(err).message })
      }
    }
    setResults(outcome)
    setUploading(false)
    const okCount = outcome.filter((r) => r.ok).length
    const failCount = outcome.length - okCount
    if (okCount > 0) {
      qc.invalidateQueries({ queryKey: ['admin-question-images'] })
      toast.success('Upload finished', `${okCount} image(s) uploaded${failCount > 0 ? `, ${failCount} failed` : ''}.`)
    } else if (failCount > 0) {
      toast.error('Upload failed', 'Check the upload status list for the errors.')
    }
  }

  const copyUrl = async (image: QuestionImage) => {
    const fullUrl = resolveAssetUrl(image.imageUrl)
    const ok = await copyToClipboard(fullUrl)
    if (ok) toast.success('URL copied', `${image.questionId}: ${fullUrl}`)
    else toast.error('Could not copy URL', 'Select the URL text and copy it manually.')
  }

  const openEdit = (image: QuestionImage) => {
    setEditImage(image)
    setEditQuestionId(image.questionId)
    setEditFile(null)
    setEditError('')
    if (replaceInputRef.current) replaceInputRef.current.value = ''
  }

  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Question Images"
        description="Upload question images, link each image to its question ID, and copy the image URL for the question JSON file."
      />

      {!canView ? (
        <Alert tone="warning">You do not have permission to view question images.</Alert>
      ) : (
        <div className="space-y-6">
          {canManage && (
            <section className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Upload question images</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Choose one or more images. Each image is linked to the question ID from its file name (without the extension), for example <strong>EXAMPLE-001.png</strong>. Edit a question ID below before upload if needed.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  <ImagePlus size={14} /> Choose images
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="sr-only"
                onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
                aria-label="Choose question images"
              />

              {pending.length > 0 && (
                <div className="mt-4 space-y-2">
                  {pending.map((item) => (
                    <div key={item.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2/40 p-2.5">
                      <img src={URL.createObjectURL(item.file)} alt={item.file.name} className="h-12 w-12 rounded-lg border border-line object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{item.file.name}</p>
                        <p className="text-[0.68rem] text-muted">{(item.file.size / 1024).toFixed(1)} KB</p>
                      </div>
                      <div className="w-full sm:w-56">
                        <Input
                          value={item.questionId}
                          onChange={(e) => setPending((prev) => prev.map((p) => p.key === item.key ? { ...p, questionId: e.target.value } : p))}
                          placeholder="Question ID"
                          maxLength={120}
                          aria-label={`Question ID for ${item.file.name}`}
                        />
                      </div>
                      <button
                        type="button"
                        className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger"
                        onClick={() => setPending((prev) => prev.filter((p) => p.key !== item.key))}
                        aria-label={`Remove ${item.file.name}`}
                        title="Remove"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button loading={uploading} disabled={pending.length === 0} onClick={uploadAll}>
                      <Upload size={15} /> Upload {pending.length} image{pending.length === 1 ? '' : 's'}
                    </Button>
                    <Button variant="secondary" onClick={() => setPending([])} disabled={uploading}>Clear list</Button>
                  </div>
                </div>
              )}

              {results.length > 0 && (
                <div className="mt-4 space-y-1.5 rounded-xl border border-line bg-surface-2/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Upload status</p>
                    <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setResults([])}>Dismiss</button>
                  </div>
                  {results.map((r, idx) => (
                    <p key={`${r.fileName}-${idx}`} className={cn('text-xs font-semibold', r.ok ? 'text-success' : 'text-danger')}>
                      {r.ok ? <CheckCircle2 size={13} className="mr-1 inline" /> : <X size={13} className="mr-1 inline" />}
                      {r.fileName} {r.questionId ? `(${r.questionId})` : ''}: {r.message}
                    </p>
                  ))}
                </div>
              )}
            </section>
          )}

          <section>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold">Uploaded images</h2>
                <p className="text-xs text-muted">Copy the image URL and add it as <strong>question_image_url</strong> in your question JSON file.</p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by question ID…"
                  className="pl-9"
                  aria-label="Search question images by question ID"
                />
              </div>
            </div>

            {imagesQuery.isLoading ? (
              <PageLoader label="Loading question images…" />
            ) : imagesQuery.isError ? (
              <Alert tone="danger" title="Could not load question images">{getApiError(imagesQuery.error).message}</Alert>
            ) : images.length === 0 ? (
              <EmptyState
                icon={<ImagePlus size={26} />}
                title={(imagesQuery.data || []).length === 0 ? 'No question images yet' : 'No image matches that question ID'}
                description={(imagesQuery.data || []).length === 0 ? 'Upload images above. Each image is stored and linked to its question ID.' : 'Try a different question ID, or clear the search.'}
              />
            ) : (
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr><th>Question ID</th><th>Image Preview</th><th>Image URL</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {images.map((image) => (
                        <tr key={image.id}>
                          <td className="whitespace-nowrap text-xs font-bold">{image.questionId}</td>
                          <td>
                            <Button variant="secondary" size="sm" onClick={() => setPreviewImage(image)}><Eye size={13} /> Preview</Button>
                          </td>
                          <td className="max-w-xs">
                            <p className="truncate text-xs text-muted" title={resolveAssetUrl(image.imageUrl)}>{resolveAssetUrl(image.imageUrl)}</p>
                            <p className="mt-0.5 text-[0.65rem] text-muted">Updated {formatDateTime(image.updatedAt)}</p>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              <Button variant="secondary" size="sm" onClick={() => copyUrl(image)}><Copy size={13} /> Copy URL</Button>
                              {canManage && <Button variant="ghost" size="sm" onClick={() => openEdit(image)}><Pencil size={13} /> Edit</Button>}
                              {canManage && <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(image)}><Trash2 size={13} /> Delete</Button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          <p className="text-xs text-muted">
            Workflow: upload images here → copy each image URL → add it to <strong>question_image_url</strong> in the JSON file → import the JSON in Question Bank → Import. Questions without an image URL import as text-only questions.
          </p>
        </div>
      )}

      {/* Preview modal */}
      <Modal
        open={!!previewImage}
        onOpenChange={(v) => !v && setPreviewImage(null)}
        title={previewImage ? `Preview — ${previewImage.questionId}` : 'Image preview'}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setPreviewImage(null)}>Close</Button>}
      >
        {previewImage && (
          <div className="space-y-3">
            <div className="flex justify-center rounded-xl border border-line bg-surface-2/40 p-4">
              <img src={resolveAssetUrl(previewImage.imageUrl)} alt={`Question ${previewImage.questionId}`} className="max-h-[26rem] max-w-full rounded-lg object-contain" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <span className="min-w-0 truncate text-xs text-muted">{resolveAssetUrl(previewImage.imageUrl)}</span>
              <Button variant="secondary" size="sm" onClick={() => copyUrl(previewImage)}><Copy size={13} /> Copy URL</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit modal */}
      <Modal
        open={!!editImage}
        onOpenChange={(v) => !replaceMutation.isPending && !v && setEditImage(null)}
        title={editImage ? `Edit image — ${editImage.questionId}` : 'Edit question image'}
        description="Change the linked question ID, replace the image file, or both."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditImage(null)} disabled={replaceMutation.isPending}>Cancel</Button>
            <Button loading={replaceMutation.isPending} disabled={!editFile} onClick={() => { setEditError(''); replaceMutation.mutate() }}>
              <Upload size={15} /> Save changes
            </Button>
          </>
        }
      >
        {editImage && (
          <div className="space-y-4">
            {editError && <Alert tone="danger">{editError}</Alert>}
            <div className="flex justify-center rounded-xl border border-line bg-surface-2/40 p-3">
              <img src={resolveAssetUrl(editImage.imageUrl)} alt={`Question ${editImage.questionId}`} className="max-h-48 max-w-full rounded-lg object-contain" />
            </div>
            <Field label="Question ID" htmlFor="qi-edit-id" required hint="The image URL stays linked to this ID in your JSON file.">
              <Input id="qi-edit-id" value={editQuestionId} onChange={(e) => setEditQuestionId(e.target.value)} maxLength={120} />
            </Field>
            <Field label="Replace image file" htmlFor="qi-edit-file" required hint="PNG, JPG, WEBP or GIF. Maximum 5 MB. The old image is removed when you save.">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => replaceInputRef.current?.click()}><ImagePlus size={14} /> Choose new image</Button>
                <span className="text-xs text-muted">{editFile ? editFile.name : 'No file selected'}</span>
              </div>
              <input
                ref={replaceInputRef}
                id="qi-edit-file"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={(e) => { setEditFile(e.target.files?.[0] || null); setEditError('') }}
              />
            </Field>
            <p className="text-xs text-muted">After you save, copy the new image URL and update <strong>question_image_url</strong> in your JSON file if you already used the old URL.</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete image for ${deleteTarget?.questionId}?`}
        description="The image file and its link are removed. Questions that already use this image URL will show a broken image until you update them."
        confirmLabel="Delete image"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  )
}
