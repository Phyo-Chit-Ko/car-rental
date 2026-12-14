import { supabase } from '@/lib/supabase';

type PickedImage = { uri: string; mimeType?: string | null; fileName?: string | null };

export async function uploadPickedImage(
  bucket: 'car-images' | 'profiles' | 'licenses',
  objectPath: string,
  image: PickedImage,
) {
  const response = await fetch(image.uri);
  if (!response.ok) throw new Error('Unable to read the selected image.');
  const file = await response.blob();
  const contentType = image.mimeType || file.type || 'image/jpeg';
  const { data, error } = await supabase.storage.from(bucket).upload(objectPath, file, {
    contentType,
    upsert: false,
  });
  if (error) throw error;
  return data.path;
}

export function imageExtension(image: PickedImage) {
  const name = image.fileName || image.uri.split('/').pop() || '';
  const extension = name.split('.').pop()?.toLowerCase();
  return extension && /^[a-z0-9]{2,5}$/.test(extension) ? extension : 'jpg';
}
