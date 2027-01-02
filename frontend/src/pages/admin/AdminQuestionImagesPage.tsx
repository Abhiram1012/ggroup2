import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ChevronLeft, ChevronRight, Copy, Eye, ImagePlus, Pencil, Search, Trash2, Upload, X } from 'lucide-react'
import { api, getApiError, resolveAssetUrl } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../components/toast'
import type { QuestionImage, QuestionImagePage, QuestionImageStatus } from '../../lib/types'
import { cn, formatDateTime } from '../../lib/utils'
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select } from '../../components/ui'

interface PendingUpload {
  key: string
  file: File
  previewUrl: string
  questionId: string
}

interface UploadResult {
  fileName: string
  questionId: string
  ok: boolean
  status: QuestionImageStatus | 'ERROR'
  message: string
}

type StatusFilter = 'ALL' | QuestionImageStatus

function statusLabel(status: QuestionImageStatus) {
  if (status === 'LINKED') return 'Linked'
  if (status === 'PENDING') return 'Pending'
  return 'Error'
}

function StatusBadge({ status }: { status: QuestionImageStatus }) {
  return (
    <Badge tone={status === 'LINKED' ? 'success' : status === 'PENDING' ? 'warning' : 'danger'}>
      {statusLabel(status)}
    </Badge>
  )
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
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [page, setPage] = useState(0)
  const [previewImage, setPreviewImage] = useState<QuestionImage | null>(null)
  const [editImage, setEditImage] = useState<QuestionImage | null>(null)
  const [editQuestionId, setEditQuestionId] = useState('')
  const [editFile, setEditFile] = useState<File | null>(null)
  const [editPreviewUrl, setEditPreviewUrl] = useState('')
  const [editError, setEditError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<QuestionImage | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(0)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    setPage(0)
  }, [statusFilter])

  const imagesQuery = useQuery({
    queryKey: ['admin-question-images', debouncedSearch, statusFilter, page],
    queryFn: async () => (await api.get<QuestionImagePage>('/admin/question-images', {
      params: {
        q: debouncedSearch || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        page,
        size: 20,
      },
    })).data,
    enabled: canView,
  })

  const pageData = imagesQuery.data
  const images = useMemo(() => pageData?.items || [], [pageData])

  const replaceMutation = useMutation({
    mutationFn: async () => {
      if (!editImage) throw new Error('No image selected.')
      const questionId = editQuestionId.trim()
      if (!questionId) throw new Error('Enter a question ID.')
      const form = new FormData()
      if (editFile) form.append('file', editFile)
      return (await api.put<QuestionImage>(`/admin/question-images/${editImage.id}`, form, {
        params: { questionId },
        headers: { 'Content-Type': 'multipart/form-data' },
      })).data
    },
    onSuccess: (image) => {
      toast.success('Question image updated', `${image.originalName || image.questionId} is now ${statusLabel(image.associationStatus)}.`)
      closeEdit()
      qc.invalidateQueries({ queryKey: ['admin-question-images'] })
      qc.invalidateQueries({ queryKey: ['admin-questions'] })
    },
    onError: (err) => setEditError(getApiError(err).message),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/question-images/${id}`),
    onSuccess: () => {
      toast.success('Question image deleted', 'The question itself was not changed.')
      setDeleteTarget(null)
      qc.invalidateQueries({ queryKey: ['admin-question-images'] })
      qc.invalidateQueries({ queryKey: ['admin-questions'] })
    },
    onError: (err) => toast.error('Could not delete image', getApiError(err).message),
  })

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const picked: PendingUpload[] = Array.from(files).map((file) => ({
      key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      questionId: '',
    }))
    setPending((prev) => [...prev, ...picked])
  }

  const removePending = (key: string) => {
    setPending((prev) => {
      const target = prev.find((item) => item.key === key)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((item) => item.key !== key)
    })
  }

  const clearPending = () => {
    pending.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    setPending([])
  }

  const missingQuestionIds = pending.filter((item) => !item.questionId.trim()).length

  const uploadAll = async () => {
    if (pending.length === 0 || uploading) return
    if (missingQuestionIds > 0) {
      toast.error('Question ID required', 'Enter a question ID for every selected image before upload.')
      return
    }
    setUploading(true)
    const batch = [...pending]
    const outcome: UploadResult[] = []
    for (const item of batch) {
      const questionId = item.questionId.trim()
      try {
        const form = new FormData()
        form.append('file', item.file)
        const created = (await api.post<QuestionImage>('/admin/question-images', form, {
          params: { questionId },
          headers: { 'Content-Type': 'multipart/form-data' },
        })).data
        const message = created.associationStatus === 'LINKED'
          ? 'Uploaded. Question exists, so the image is linked.'
          : 'Uploaded. Question does not exist yet, so the image is pending and will link on import.'
        outcome.push({ fileName: item.file.name, questionId: created.questionId, ok: true, status: created.associationStatus, message })
      } catch (err) {
        outcome.push({ fileName: item.file.name, questionId, ok: false, status: 'ERROR', message: getApiError(err).message })
      }
    }
    batch.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    setPending([])
    setResults(outcome)
    setUploading(false)
    const okCount = outcome.filter((r) => r.ok).length
    const failCount = outcome.length - okCount
    if (okCount > 0) {
      qc.invalidateQueries({ queryKey: ['admin-question-images'] })
      qc.invalidateQueries({ queryKey: ['admin-questions'] })
      toast.success('Upload finished', `${okCount} image(s) uploaded${failCount > 0 ? `, ${failCount} failed` : ''}.`)
    } else if (failCount > 0) {
      toast.error('Upload failed', 'Check the upload status list for the error reason.')
    }
  }

  const copyUrl = async (image: QuestionImage) => {
    const fullUrl = resolveAssetUrl(image.imageUrl)
    const ok = await copyToClipboard(fullUrl)
    if (ok) toast.success('URL copied', fullUrl)
    else toast.error('Could not copy URL', 'Select the URL text and copy it manually.')
  }

  const closeEdit = () => {
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl)
    setEditImage(null)
    setEditFile(null)
    setEditPreviewUrl('')
    setEditError('')
  }

  const openEdit = (image: QuestionImage) => {
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl)
    setEditImage(image)
    setEditQuestionId(image.questionId)
    setEditFile(null)
    setEditPreviewUrl('')
    setEditError('')
    if (replaceInputRef.current) replaceInputRef.current.value = ''
  }

  const editChanged = !!editImage && (!!editFile || editQuestionId.trim() !== editImage.questionId)

  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Question Images"
        description="Upload question images with any file name, enter the question ID by hand, and let the system link images to questions automatically."
      />

      {!canView ? (
        <Alert tone="warning">You do not have permission to view question images.</Alert>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="card p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.08em] text-muted">Total Images</p>
              <p className="mt-1 font-display text-2xl font-semibold">{pageData?.total ?? 0}</p>
            </div>
            <div className="card p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.08em] text-success">Linked Images</p>
              <p className="mt-1 font-display text-2xl font-semibold text-success">{pageData?.linkedCount ?? 0}</p>
            </div>
            <div className="card p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.08em] text-warning">Pending Images</p>
              <p className="mt-1 font-display text-2xl font-semibold text-warning">{pageData?.pendingCount ?? 0}</p>
            </div>
            <div className="card p-4">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.08em] text-danger">Failed Uploads</p>
              <p className="mt-1 font-display text-2xl font-semibold text-danger">{pageData?.errorCount ?? 0}</p>
            </div>
          </section>

          {canManage && (
            <section className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Upload question images</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Choose one or more images with any file name. Enter a question ID for each image. The upload works even when the question does not exist yet.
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
                <div className="mt-4 space-y-3">
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="table-base">
                      <thead>
                        <tr><th>Image</th><th>Original Filename</th><th>Question ID</th><th>Status</th><th /></tr>
                      </thead>
                      <tbody>
                        {pending.map((item) => {
                          const missing = !item.questionId.trim()
                          return (
                            <tr key={item.key}>
                              <td>
                                <img src={item.previewUrl} alt={item.file.name} className="h-14 w-14 rounded-lg border border-line object-cover" />
                              </td>
                              <td>
                                <p className="max-w-[16rem] break-words text-xs font-bold">{item.file.name}</p>
                                <p className="text-[0.68rem] text-muted">{(item.file.size / 1024).toFixed(1)} KB</p>
                              </td>
                              <td>
                                <Input
                                  value={item.questionId}
                                  onChange={(e) => setPending((prev) => prev.map((p) => p.key === item.key ? { ...p, questionId: e.target.value } : p))}
                                  placeholder="Enter question ID"
                                  maxLength={120}
                                  aria-label={`Question ID for ${item.file.name}`}
                                  className={cn(missing && 'border-danger')}
                                />
                              </td>
                              <td>
                                {missing ? <Badge tone="danger">Question ID needed</Badge> : <Badge tone="neutral">Ready</Badge>}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger"
                                  onClick={() => removePending(item.key)}
                                  aria-label={`Remove ${item.file.name}`}
                                  title="Remove"
                                >
                                  <X size={15} />
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  {missingQuestionIds > 0 && (
                    <Alert tone="warning">Enter a question ID for each selected image. {missingQuestionIds} image(s) still need a question ID.</Alert>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button loading={uploading} disabled={pending.length === 0 || missingQuestionIds > 0} onClick={uploadAll}>
                      <Upload size={15} /> Upload {pending.length} image{pending.length === 1 ? '' : 's'}
                    </Button>
                    <Button variant="secondary" onClick={clearPending} disabled={uploading}>Clear list</Button>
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
                    <p key={`${r.fileName}-${idx}`} className={cn('text-xs font-semibold', r.status === 'LINKED' ? 'text-success' : r.status === 'PENDING' ? 'text-warning' : 'text-danger')}>
                      {r.ok ? <CheckCircle2 size={13} className="mr-1 inline" /> : <X size={13} className="mr-1 inline" />}
                      {r.fileName} ({r.questionId}): {r.message}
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
                <p className="text-xs text-muted">Search by question ID or filename. Filter by association status. Linked images show automatically in mock tests.</p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <div className="relative w-full sm:w-72">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search question ID or filename…"
                    className="pl-9"
                    aria-label="Search question images"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  aria-label="Filter by status"
                  className="sm:w-40"
                >
                  <option value="ALL">All Images</option>
                  <option value="LINKED">Linked</option>
                  <option value="PENDING">Pending</option>
                  <option value="ERROR">Error</option>
                </Select>
              </div>
            </div>

            {imagesQuery.isLoading ? (
              <PageLoader label="Loading question images…" />
            ) : imagesQuery.isError ? (
              <Alert tone="danger" title="Could not load question images">{getApiError(imagesQuery.error).message}</Alert>
            ) : images.length === 0 ? (
              <EmptyState
                icon={<ImagePlus size={26} />}
                title={(pageData?.total ?? 0) === 0 ? 'No question images yet' : 'No image matches your search'}
                description={(pageData?.total ?? 0) === 0 ? 'Upload images above. Images stay pending until their question ID exists.' : 'Try a different question ID, filename, or filter.'}
              />
            ) : (
              <>
                <div className="card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="table-base">
                      <thead>
                        <tr><th>Image Preview</th><th>Original Filename</th><th>Question ID</th><th>Status</th><th>Actions</th></tr>
                      </thead>
                      <tbody>
                        {images.map((image) => (
                          <tr key={image.id}>
                            <td>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setPreviewImage(image)}
                                  className="shrink-0 overflow-hidden rounded-lg border border-line"
                                  aria-label={`Preview ${image.originalName || image.questionId}`}
                                  title="Open preview"
                                >
                                  <img src={resolveAssetUrl(image.imageUrl)} alt={image.originalName || `Question ${image.questionId}`} className="h-14 w-14 object-cover" />
                                </button>
                                <Button variant="secondary" size="sm" onClick={() => setPreviewImage(image)}><Eye size={13} /> Preview</Button>
                              </div>
                            </td>
                            <td>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="max-w-[16rem] break-words text-xs font-bold">{image.originalName || '—'}</span>
                                <StatusBadge status={image.associationStatus} />
                              </div>
                              <p className="mt-0.5 text-[0.65rem] text-muted">Uploaded {formatDateTime(image.createdAt)}</p>
                              {image.errorMessage && <p className="mt-0.5 text-[0.68rem] font-semibold text-danger">{image.errorMessage}</p>}
                            </td>
                            <td className="whitespace-nowrap text-xs font-bold">{image.questionId}</td>
                            <td>
                              <StatusBadge status={image.associationStatus} />
                              {image.errorMessage && <p className="mt-1 max-w-[14rem] text-[0.68rem] text-danger">{image.errorMessage}</p>}
                            </td>
                            <td>
                              <div className="flex flex-wrap gap-1">
                                <Button variant="secondary" size="sm" onClick={() => copyUrl(image)}><Copy size={13} /> Copy URL</Button>
                                {canManage && <Button variant="ghost" size="sm" onClick={() => openEdit(image)}><Pencil size={13} /> Edit</Button>}
                                {canManage && <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(image)}><Trash2 size={13} /> Delete</Button>}
                              </div>
                              <p className="mt-1 max-w-[16rem] truncate text-[0.65rem] text-muted" title={resolveAssetUrl(image.imageUrl)}>{resolveAssetUrl(image.imageUrl)}</p>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                {(pageData?.totalPages ?? 0) > 1 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted">
                      Page {(pageData?.page ?? 0) + 1} of {pageData?.totalPages} · {pageData?.total} image(s)
                    </p>
                    <div className="flex gap-1">
                      <Button variant="secondary" size="sm" disabled={(pageData?.page ?? 0) <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                        <ChevronLeft size={14} /> Previous
                      </Button>
                      <Button variant="secondary" size="sm" disabled={(pageData?.page ?? 0) + 1 >= (pageData?.totalPages ?? 0)} onClick={() => setPage((p) => p + 1)}>
                        Next <ChevronRight size={14} />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          <p className="text-xs text-muted">
            Workflow: upload images with any filename → enter each question ID by hand → images stay <strong>Pending</strong> if the question does not exist → import or create the question → matching images link automatically and appear in mock tests. If the JSON has <strong>question_image_url</strong>, that URL is used first; otherwise the first uploaded image for the question ID is used.
          </p>
        </div>
      )}

      {/* Preview modal */}
      <Modal
        open={!!previewImage}
        onOpenChange={(v) => !v && setPreviewImage(null)}
        title={previewImage ? `Preview — ${previewImage.originalName || previewImage.questionId}` : 'Image preview'}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setPreviewImage(null)}>Close</Button>}
      >
        {previewImage && (
          <div className="space-y-3">
            <div className="flex justify-center rounded-xl border border-line bg-surface-2/40 p-4">
              <img src={resolveAssetUrl(previewImage.imageUrl)} alt={previewImage.originalName || `Question ${previewImage.questionId}`} className="max-h-[26rem] max-w-full rounded-lg object-contain" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold">{previewImage.questionId} <StatusBadge status={previewImage.associationStatus} /></p>
                <p className="truncate text-[0.68rem] text-muted">{resolveAssetUrl(previewImage.imageUrl)}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => copyUrl(previewImage)}><Copy size={13} /> Copy URL</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit modal */}
      <Modal
        open={!!editImage}
        onOpenChange={(v) => !replaceMutation.isPending && !v && closeEdit()}
        title={editImage ? `Edit image — ${editImage.originalName || editImage.questionId}` : 'Edit question image'}
        description="Change the question ID, replace the image file, or both. The question ID stays with the image when you replace the file."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeEdit} disabled={replaceMutation.isPending}>Cancel</Button>
            <Button loading={replaceMutation.isPending} disabled={!editChanged} onClick={() => { setEditError(''); replaceMutation.mutate() }}>
              <Upload size={15} /> Save changes
            </Button>
          </>
        }
      >
        {editImage && (
          <div className="space-y-4">
            {editError && <Alert tone="danger">{editError}</Alert>}
            <div className="flex justify-center rounded-xl border border-line bg-surface-2/40 p-3">
              <img src={editPreviewUrl || resolveAssetUrl(editImage.imageUrl)} alt={editImage.originalName || `Question ${editImage.questionId}`} className="max-h-48 max-w-full rounded-lg object-contain" />
            </div>
            <Field label="Question ID" htmlFor="qi-edit-id" required hint="The image links to this question ID. Status becomes Linked if the question exists, else Pending.">
              <Input id="qi-edit-id" value={editQuestionId} onChange={(e) => { setEditQuestionId(e.target.value); setEditError('') }} maxLength={120} />
            </Field>
            <Field label="Replace image (optional)" htmlFor="qi-edit-file" hint="PNG, JPG, WEBP or GIF. Maximum 5 MB. Leave empty to change only the question ID.">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => replaceInputRef.current?.click()}><ImagePlus size={14} /> Choose new image</Button>
                <span className="text-xs text-muted">{editFile ? editFile.name : 'No new file selected'}</span>
              </div>
              <input
                ref={replaceInputRef}
                id="qi-edit-file"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null
                  if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl)
                  setEditFile(file)
                  setEditPreviewUrl(file ? URL.createObjectURL(file) : '')
                  setEditError('')
                }}
              />
            </Field>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && !deleteMutation.isPending && setDeleteTarget(null)}
        title={`Delete image for ${deleteTarget?.questionId}?`}
        description="This removes the image file and its association. The question is not deleted. If the question uses this image, it switches to the next linked image or shows no image."
        confirmLabel="Delete image"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  )
}
