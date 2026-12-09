import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, FormEvent } from 'react'
import {
  Check,
  Gift,
  ImagePlus,
  PackageOpen,
  Repeat2,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { CAMPUSES, CATEGORIES, INTEREST_TAGS, imageUrl, itemsApi } from '../api/items'
import type { Campus, Category, Item, ItemInput, ItemMode, InterestTag } from '../api/items'
import { errorMessage } from '../api/client'
import { ProductCard1 } from './product-card-1'
import { InfoHint } from './InfoHint'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog'
import { AspectRatio } from './ui/aspect-ratio'
import { Button } from './ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from './ui/field'
import { Input } from './ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from './ui/input-group'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Separator } from './ui/separator'
import { Spinner } from './ui/spinner'
import { Textarea } from './ui/textarea'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_IMAGES = 3

const modes: {
  value: ItemMode
  label: string
  description: string
  icon: typeof Tag
}[] = [
  { value: 'sale', label: '二手出售', description: '填写售价，线下协商交易', icon: Tag },
  { value: 'borrow', label: '免费借还', description: '约定借还时间，不收费用', icon: Repeat2 },
  { value: 'gift', label: '免费转赠', description: '免费领取，线下完成交接', icon: Gift },
]

type FieldName = 'title' | 'description' | 'price' | 'borrow_note'
type FieldErrors = Partial<Record<FieldName, string>>

function initialInput(initial?: Item): ItemInput {
  return {
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    category: initial?.category ?? CATEGORIES[0],
    mode: initial?.mode ?? 'sale',
    campus: initial?.campus ?? CAMPUSES[0],
    price_cents: initial?.price_cents ?? null,
    borrow_note: initial?.borrow_note ?? null,
    interest_tags: (initial?.interest_tags ?? []) as InterestTag[],
  }
}

function inputSnapshot(input: ItemInput) {
  return JSON.stringify({
    ...input,
    price_cents: input.price_cents ?? null,
    borrow_note: input.borrow_note ?? null,
    interest_tags: [...input.interest_tags],
  })
}

export function ItemForm({
  initial,
  onSuccess,
  onCancel,
}: {
  initial?: Item
  onSuccess: (item: Item) => void
  onCancel?: () => void
}) {
  const fileInput = useRef<HTMLInputElement | null>(null)
  const uploadedFiles = useRef(new Set<File>())
  const submitted = useRef(false)
  const initialSnapshot = useRef(inputSnapshot(initialInput(initial)))
  const [savedItem, setSavedItem] = useState<Item | undefined>(initial)
  const [input, setInput] = useState<ItemInput>(() => initialInput(initial))
  const [files, setFiles] = useState<File[]>([])
  const [filePreviews, setFilePreviews] = useState<string[]>([])
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [imageError, setImageError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [pendingDestination, setPendingDestination] = useState<string | null>(null)

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file))
    setFilePreviews(urls)
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [files])

  const currentSavedImages = savedItem?.images ?? initial?.images ?? []
  const imageCount = currentSavedImages.length + files.length
  const editLocked = Boolean(
    initial?.status === 'published' && initial.availability !== 'available',
  )
  const dirty =
    inputSnapshot(input) !== initialSnapshot.current ||
    files.length > 0 ||
    currentSavedImages.length !== (initial?.images.length ?? 0)

  const previewItem = useMemo<Item>(() => {
    const imageSource = filePreviews[0] ?? currentSavedImages[0]?.url
    return {
      id: savedItem?.id ?? 0,
      owner_id: initial?.owner.id ?? 0,
      title: input.title.trim() || '物品名称',
      description: input.description.trim() || '填写物品描述后会在这里显示',
      category: input.category,
      mode: input.mode,
      campus: input.campus,
      price_cents: input.mode === 'sale' ? input.price_cents ?? null : null,
      borrow_note: input.mode === 'borrow' ? input.borrow_note ?? null : null,
      status: savedItem?.status ?? 'published',
      availability: savedItem?.availability ?? 'available',
      interest_tags: input.interest_tags,
      images: imageSource
        ? [{ id: savedItem?.images[0]?.id ?? 0, url: imageSource, content_type: 'image/png' }]
        : [],
      owner: initial?.owner ?? { id: 0, nickname: '你' },
      created_at: savedItem?.created_at ?? new Date().toISOString(),
      updated_at: savedItem?.updated_at ?? new Date().toISOString(),
    }
  }, [
    currentSavedImages,
    filePreviews,
    initial?.owner,
    input.borrow_note,
    input.campus,
    input.category,
    input.description,
    input.interest_tags,
    input.mode,
    input.price_cents,
    input.title,
    savedItem,
  ])

  useEffect(() => {
    if (!dirty) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [dirty])

  useEffect(() => {
    if (!dirty) return
    const interceptNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest('a')
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const href = anchor.getAttribute('href')
      if (!href || href.startsWith('#') || href === `${window.location.pathname}${window.location.search}`) return
      event.preventDefault()
      setPendingDestination(href)
      setDiscardOpen(true)
    }
    document.addEventListener('click', interceptNavigation, true)
    return () => document.removeEventListener('click', interceptNavigation, true)
  }, [dirty])

  const change = <Key extends keyof ItemInput>(key: Key, value: ItemInput[Key]) => {
    setInput(previous => ({ ...previous, [key]: value }))
    if (key === 'title' || key === 'description' || key === 'price_cents' || key === 'borrow_note') {
      const errorKey = key === 'price_cents' ? 'price' : key
      setFieldErrors(previous => ({ ...previous, [errorKey]: undefined }))
    }
    setFormError(null)
  }

  const selectMode = (mode: ItemMode) => {
    if (editLocked) return
    change('mode', mode)
  }

  const acceptFiles = (selected: File[]) => {
    setFormError(null)
    setImageError(null)
    if (currentSavedImages.length + selected.length > MAX_IMAGES) {
      setImageError(`最多选择 ${MAX_IMAGES} 张图片`)
      return
    }
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setImageError('仅支持 JPEG、PNG 或 WebP 图片')
      return
    }
    if (selected.some(file => file.size > MAX_IMAGE_BYTES)) {
      setImageError('单张图片不能超过 5 MB')
      return
    }
    setFiles(selected)
  }

  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    acceptFiles(Array.from(event.target.files ?? []))
    event.target.value = ''
  }

  const dropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    acceptFiles(Array.from(event.dataTransfer.files))
  }

  const removeFile = (index: number) => {
    setFiles(files.filter((_, fileIndex) => fileIndex !== index))
    setImageError(null)
  }

  const removeSavedImage = async (imageId: number) => {
    if (!savedItem || busy) return
    setBusy(true)
    setFormError(null)
    try {
      setSavedItem(await itemsApi.removeImage(savedItem.id, imageId))
    } catch (failure) {
      setFormError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const validate = () => {
    const errors: FieldErrors = {}
    if (input.title.trim().length < 2) errors.title = '请填写至少 2 个字的物品名称'
    if (!input.description.trim()) errors.description = '请填写物品描述'
    if (input.mode === 'sale' && (!input.price_cents || input.price_cents <= 0)) errors.price = '请输入大于 0 的售价'
    if (input.mode === 'borrow' && !input.borrow_note?.trim()) errors.borrow_note = '请填写借用说明'
    setFieldErrors(errors)
    if (imageError) return false
    return Object.keys(errors).length === 0
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitted.current || busy || !validate()) return
    submitted.current = true
    setBusy(true)
    setFormError(null)
    try {
      let item = savedItem
      const payload: ItemInput = {
        ...input,
        title: input.title.trim(),
        description: input.description.trim(),
        price_cents: input.mode === 'sale' ? input.price_cents : null,
        borrow_note: input.mode === 'borrow' ? input.borrow_note?.trim() ?? null : null,
      }
      item = item ? await itemsApi.update(item.id, payload) : await itemsApi.create(payload)
      setSavedItem(item)
      for (const file of files) {
        if (uploadedFiles.current.has(file)) continue
        item = await itemsApi.upload(item.id, file)
        uploadedFiles.current.add(file)
      }
      onSuccess(item)
    } catch (failure) {
      setFormError(errorMessage(failure))
    } finally {
      submitted.current = false
      setBusy(false)
    }
  }

  const requestCancel = () => {
    if (busy) return
    if (!dirty) {
      onCancel?.()
      return
    }
    setPendingDestination(null)
    setDiscardOpen(true)
  }

  const discardAndLeave = () => {
    setDiscardOpen(false)
    if (pendingDestination) {
      const destination = pendingDestination
      setPendingDestination(null)
      window.location.assign(destination)
      return
    }
    onCancel?.()
  }

  return (
    <>
      <div className="item-editor-workspace">
        <form className="item-editor-form" onSubmit={submit} noValidate aria-label={initial ? '编辑物品' : '发布物品'}>
          <section className="item-editor-section" aria-labelledby="editor-mode-title">
            <div className="item-editor-section-heading">
              <div>
                <h2 id="editor-mode-title">流通方式</h2>
                <p>选择物品如何交给下一位同学。</p>
              </div>
              {editLocked && <InfoHint text="该物品已有进行中的业务，流通方式暂不可修改。" />}
            </div>
            <RadioGroup
              value={input.mode}
              onValueChange={value => selectMode(value as ItemMode)}
              aria-label="物品流通方式"
              className="item-mode-options"
              disabled={busy || editLocked}
            >
              {modes.map(option => {
                const Icon = option.icon
                return (
                  <label
                    key={option.value}
                    className="item-mode-option"
                    data-selected={input.mode === option.value}
                  >
                    <RadioGroupItem value={option.value} disabled={busy || editLocked} />
                    <span className="item-mode-icon"><Icon size={18} /></span>
                    <span className="item-mode-copy">
                      <strong>{option.label}</strong>
                      <small>{option.description}</small>
                    </span>
                  </label>
                )
              })}
            </RadioGroup>
          </section>

          <Separator />

          <section className="item-editor-section" aria-labelledby="editor-basic-title">
            <div className="item-editor-section-heading">
              <div>
                <h2 id="editor-basic-title">基本信息</h2>
                <p>名称、分类和描述会直接出现在物品卡片中。</p>
              </div>
            </div>
            <FieldGroup>
              <Field data-invalid={Boolean(fieldErrors.title)}>
                <FieldLabel htmlFor="item-title">物品名称</FieldLabel>
                <Input
                  id="item-title"
                  value={input.title}
                  onChange={event => change('title', event.target.value)}
                  maxLength={100}
                  placeholder="例如：课程相机"
                  aria-invalid={Boolean(fieldErrors.title)}
                />
                <FieldError>{fieldErrors.title}</FieldError>
              </Field>

              <div className="item-editor-field-grid">
                <Field>
                  <FieldLabel htmlFor="item-category">分类</FieldLabel>
                  <Select value={input.category} onValueChange={value => change('category', value as Category)} disabled={busy}>
                    <SelectTrigger id="item-category" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="item-campus">所属校区</FieldLabel>
                  <Select value={input.campus} onValueChange={value => change('campus', value as Campus)} disabled={busy}>
                    <SelectTrigger id="item-campus" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CAMPUSES.map(campus => <SelectItem key={campus} value={campus}>{campus}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field data-invalid={Boolean(fieldErrors.description)}>
                <div className="item-editor-label-row">
                  <FieldLabel htmlFor="item-description">物品描述</FieldLabel>
                  <span>{input.description.length} / 4000</span>
                </div>
                <Textarea
                  id="item-description"
                  value={input.description}
                  onChange={event => change('description', event.target.value)}
                  maxLength={4000}
                  placeholder="说明使用情况、成色或交接方式"
                  aria-invalid={Boolean(fieldErrors.description)}
                />
                <FieldError>{fieldErrors.description}</FieldError>
              </Field>

              {input.mode === 'sale' && (
                <Field data-invalid={Boolean(fieldErrors.price)}>
                  <div className="item-editor-label-row">
                    <FieldLabel htmlFor="item-price">售价（元）</FieldLabel>
                    <InfoHint text="价格仅用于展示，付款和交付由双方线下协商。" />
                  </div>
                  <InputGroup>
                    <InputGroupAddon><InputGroupText>¥</InputGroupText></InputGroupAddon>
                    <InputGroupInput
                      id="item-price"
                      type="number"
                      min="0.01"
                      step="0.01"
                      disabled={busy || editLocked}
                      value={input.price_cents ? input.price_cents / 100 : ''}
                      onChange={event => change('price_cents', event.target.value ? Math.round(Number(event.target.value) * 100) : null)}
                      aria-invalid={Boolean(fieldErrors.price)}
                    />
                    <InputGroupAddon align="inline-end"><InputGroupText>元</InputGroupText></InputGroupAddon>
                  </InputGroup>
                  <FieldError>{fieldErrors.price}</FieldError>
                </Field>
              )}

              {input.mode === 'borrow' && (
                <Field data-invalid={Boolean(fieldErrors.borrow_note)}>
                  <FieldLabel htmlFor="item-borrow-note">借用说明</FieldLabel>
                  <Textarea
                    id="item-borrow-note"
                    value={input.borrow_note ?? ''}
                    onChange={event => change('borrow_note', event.target.value)}
                    maxLength={1000}
                    placeholder="说明可借用时间和注意事项"
                    aria-invalid={Boolean(fieldErrors.borrow_note)}
                  />
                  <FieldDescription>免费借用，不收取租金、押金或手续费。</FieldDescription>
                  <FieldError>{fieldErrors.borrow_note}</FieldError>
                </Field>
              )}
            </FieldGroup>
          </section>

          <Separator />

          <section className="item-editor-section" aria-labelledby="editor-images-title">
            <div className="item-editor-section-heading">
              <div>
                <h2 id="editor-images-title">物品图片</h2>
                <p>首张图片会作为物品卡片封面。</p>
              </div>
              <InfoHint text="JPEG、PNG、WebP；最多 3 张，每张不超过 5 MB。" />
            </div>
            <input
              ref={fileInput}
              id="item-images"
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={chooseFiles}
              aria-label="物品图片"
            />
            <div
              className={`item-image-grid ${dragging ? 'is-dragging' : ''}`}
              onDragOver={event => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={dropFiles}
            >
              {currentSavedImages.map((image, index) => (
                <div className="item-image-preview" key={`saved-${image.id}`}>
                  <AspectRatio ratio={4 / 3}>
                    <img src={imageUrl(image.url)} alt={`已上传图片 ${index + 1}`} />
                  </AspectRatio>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    aria-label={`移除已上传图片 ${index + 1}`}
                    disabled={busy}
                    onClick={() => void removeSavedImage(image.id)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              ))}
              {files.map((file, index) => (
                <div className="item-image-preview" key={`${file.name}-${file.lastModified}-${index}`}>
                  <AspectRatio ratio={4 / 3}>
                    {filePreviews[index]
                      ? <img src={filePreviews[index]} alt={`图片预览 ${index + 1}`} />
                      : <div className="item-image-loading" />}
                  </AspectRatio>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    aria-label={`移除第 ${index + 1} 张图片`}
                    onClick={() => removeFile(index)}
                  >
                    <X size={15} />
                  </Button>
                </div>
              ))}
              {imageCount < MAX_IMAGES && (
                <button type="button" className="item-image-add" onClick={() => fileInput.current?.click()}>
                  <ImagePlus size={23} />
                  <span>添加图片</span>
                  <small>{imageCount} / {MAX_IMAGES}</small>
                </button>
              )}
            </div>
            {imageError && <p className="item-editor-error" role="alert">{imageError}</p>}
          </section>

          <Separator />

          <section className="item-editor-section" aria-labelledby="editor-tags-title">
            <div className="item-editor-section-heading">
              <div>
                <h2 id="editor-tags-title">兴趣标签</h2>
                <p>选择与物品相关的标签，方便同学筛选。</p>
              </div>
            </div>
            <FieldSet>
              <FieldLegend className="sr-only">兴趣标签</FieldLegend>
              <ToggleGroup
                multiple
                value={input.interest_tags}
                onValueChange={values => change('interest_tags', values as InterestTag[])}
                className="item-tag-options"
                disabled={busy}
              >
                {INTEREST_TAGS.map(tag => (
                  <ToggleGroupItem key={tag} value={tag} variant="outline">
                    <Tag size={14} />
                    {tag}
                    {input.interest_tags.includes(tag) && <Check size={14} />}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>
          </section>

          {formError && <p className="item-editor-error" role="alert">{formError}</p>}

          <div className="item-editor-actions">
            <Button type="button" variant="outline" onClick={requestCancel} disabled={busy}>取消</Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : <Upload size={16} />}
              {busy ? '正在保存…' : initial ? '保存修改' : '发布物品'}
            </Button>
          </div>
        </form>

        <aside className="item-editor-preview" aria-label="实时预览">
          <div className="item-editor-preview-heading">
            <div>
              <h2>实时预览</h2>
              <p>预览效果与物品卡片一致</p>
            </div>
            <span>预览</span>
          </div>
          <div className="item-editor-preview-card" aria-hidden="true">
            <ProductCard1 item={previewItem} onPreview={() => undefined} />
          </div>
          <div className="item-editor-preview-note">
            <PackageOpen size={16} />
            <span>{imageCount ? `已选择 ${imageCount} 张图片` : '未上传图片时显示分类占位图'}</span>
          </div>
        </aside>
      </div>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放弃未保存的修改？</AlertDialogTitle>
            <AlertDialogDescription>离开后，本次填写的内容和已选择图片不会保留。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续编辑</AlertDialogCancel>
            <AlertDialogAction onClick={discardAndLeave}>放弃修改</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
