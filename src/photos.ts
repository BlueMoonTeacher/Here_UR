import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { deleteObject, getBlob, ref, uploadBytes } from 'firebase/storage'
import { auth, db, storage } from './firebase'
import { checkDate } from './model'

export type Album = {
  id: string
  title: string
  date: string
  uid: string
  createdAt: number
}

export type Photo = {
  id: string
  albumId: string
  uid: string
  caption: string
  likes: Record<string, true>
  createdAt: number
}

type Size = 'thumb' | 'full'
type PhotoKey = Pick<Photo, 'id' | 'albumId' | 'uid'>
type ErrorHandler = (error: Error) => void

function currentUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('사진첩을 이용하려면 다시 로그인해 주세요.')
  return uid
}

function photoCollection(albumId: string) {
  return collection(db, 'albums', albumId, 'photos')
}

function imageRef(photo: PhotoKey, size: Size) {
  return ref(storage, `albums/${photo.albumId}/${photo.uid}/${photo.id}/${size}.jpg`)
}

export function watchAlbums(next: (albums: Album[]) => void, onError: ErrorHandler) {
  const albums = query(collection(db, 'albums'), orderBy('date', 'desc'))
  // The photo read rule requires a committed parent album. Wait for the
  // server acknowledgement before subscribing to its photos.
  return onSnapshot(
    albums,
    { includeMetadataChanges: true },
    (snapshot) => {
      next(
        snapshot.docs
          .filter((item) => !item.metadata.hasPendingWrites)
          .map((item) => {
            const { title, date, uid, createdAt } = item.data({ serverTimestamps: 'estimate' })
            return { id: item.id, title, date, uid, createdAt: createdAt.toMillis() }
          }),
      )
    },
    onError,
  )
}

export function watchPhotos(albumId: string, next: (photos: Photo[]) => void, onError: ErrorHandler) {
  const photos = query(photoCollection(albumId), orderBy('createdAt', 'desc'))
  return onSnapshot(
    photos,
    (snapshot) => {
      next(
        snapshot.docs.map((item) => {
          const { uid, caption, createdAt, likes } = item.data({ serverTimestamps: 'estimate' })
          return { id: item.id, albumId, uid, caption, likes, createdAt: createdAt.toMillis() }
        }),
      )
    },
    onError,
  )
}

export async function createAlbum(title: string, date: string): Promise<string> {
  title = title.trim()
  if (!title || title.length > 50) throw new Error('사진첩 이름을 50자 이내로 입력해 주세요.')
  checkDate(date.slice(0, 7), date)
  const album = await addDoc(collection(db, 'albums'), {
    title,
    date,
    uid: currentUid(),
    createdAt: serverTimestamp(),
  })
  return album.id
}

// Re-encoding also strips EXIF metadata such as GPS coordinates.
async function resize(image: HTMLImageElement, size: Size) {
  const thumb = size === 'thumb'
  const { naturalWidth: width, naturalHeight: height } = image
  const scale = Math.min(1, (thumb ? 560 : 2400) / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('사진을 처리하지 못했어요. 브라우저를 다시 열어 주세요.')
  try {
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [thumb ? 0.8 : 0.9, 0.68]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob && blob.size <= (thumb ? 512 : 6144) * 1024) return blob
    }
    throw new Error('사진 크기를 조금 줄인 뒤 다시 올려 주세요.')
  } finally {
    canvas.width = canvas.height = 0
  }
}

async function prepareImages(file: File) {
  if (file.size > 32 * 1024 * 1024) throw new Error('사진 한 장당 32MB까지 올릴 수 있어요.')
  const unsupported = '이 사진을 열 수 없어요. JPG나 PNG로 바꿔서 올려 주세요.'
  if (file.type && !/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type)) {
    throw new Error(unsupported)
  }
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode().catch(() => {
      throw new Error(unsupported)
    })
    const full = await resize(image, 'full')
    const thumb = await resize(image, 'thumb')
    return { full, thumb }
  } finally {
    URL.revokeObjectURL(url)
    image.removeAttribute('src')
  }
}

export async function uploadPhoto(albumId: string, file: File, caption = ''): Promise<void> {
  const uid = currentUid()
  caption = caption.trim()
  if (caption.length > 120) throw new Error('사진 설명은 120자 이내로 입력해 주세요.')
  const photo = doc(photoCollection(albumId))
  const key = { id: photo.id, albumId, uid }
  const images = await prepareImages(file)
  const uploaded: Size[] = []
  try {
    for (const size of ['full', 'thumb'] as const) {
      await uploadBytes(imageRef(key, size), images[size], {
        contentType: 'image/jpeg',
        cacheControl: 'private, no-store',
      })
      uploaded.push(size)
    }
    // Only publish metadata after both images are available.
    await setDoc(photo, { uid, caption, createdAt: serverTimestamp(), likes: {} })
  } catch (error) {
    await Promise.allSettled(uploaded.map((size) => deleteObject(imageRef(key, size))))
    throw error
  }
}

export function getPhotoBlob(photo: Photo, size: Size = 'thumb'): Promise<Blob> {
  return getBlob(imageRef(photo, size))
}

export function toggleLike(photo: Photo): Promise<void> {
  const uid = currentUid()
  return updateDoc(
    doc(photoCollection(photo.albumId), photo.id),
    new FieldPath('likes', uid),
    photo.likes[uid] ? deleteField() : true,
  )
}

export async function deletePhoto(photo: Photo): Promise<void> {
  if (currentUid() !== photo.uid) throw new Error('직접 올린 사진만 삭제할 수 있어요.')
  // Keep the document until both files are gone so an interrupted delete can be retried.
  for (const size of ['full', 'thumb'] as const) {
    try {
      await deleteObject(imageRef(photo, size))
    } catch (error) {
      if ((error as { code?: string }).code !== 'storage/object-not-found') throw error
    }
  }
  await deleteDoc(doc(photoCollection(photo.albumId), photo.id))
}
