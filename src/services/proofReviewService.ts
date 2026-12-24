import RNFS from 'react-native-fs';
import {supabase} from '../config/supabase';

export type ProofReview = {
  result: 'appears_relevant' | 'unclear' | 'not_relevant';
  confidence: number;
  explanation: string;
  visible_evidence: string;
  limitations: string;
  provider: string;
  model: string;
  reviewed_at: string;
  human_review_required: true;
};

const decodeBase64 = (input: string): Uint8Array => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const cleaned = input.replace(/[^A-Za-z0-9+/]/g, '');
  const output = new Uint8Array(Math.floor((cleaned.length * 3) / 4));
  let value = 0;
  let bits = 0;
  let offset = 0;
  for (let index = 0; index < cleaned.length; index += 1) {
    value = (value << 6) | alphabet.indexOf(cleaned[index]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output[offset++] = (value >> bits) & 0xff;
    }
  }
  return output.subarray(0, offset);
};

export class ProofReviewService {
  static async uploadAndReview(photoUri: string, taskTitle: string): Promise<ProofReview> {
    const {data: userData, error: userError} = await supabase.auth.getUser();
    const user = userData.user;
    if (userError || !user) throw new Error('Sign in again before uploading task proof.');

    let localPath = photoUri.startsWith('file://') ? photoUri.slice('file://'.length) : photoUri;
    if (/^https?:\/\//i.test(photoUri)) {
      const cachedPhotoPath = `${RNFS.CachesDirectoryPath}/komore-proof-review-${Date.now()}.jpg`;
      const download = await RNFS.downloadFile({fromUrl: photoUri, toFile: cachedPhotoPath}).promise;
      if (download.statusCode < 200 || download.statusCode >= 300) {
        throw new Error('Could not download the private photo. Reopen the proof screen and try again.');
      }
      localPath = cachedPhotoPath;
    }
    const base64 = await RNFS.readFile(decodeURIComponent(localPath), 'base64');
    const bytes = decodeBase64(base64);
    if (!bytes.length) throw new Error('The captured photo is empty. Please take it again.');
    if (bytes.byteLength > 12 * 1024 * 1024) throw new Error('This photo is larger than 12 MB. Please capture a smaller image.');

    const {data: proof, error: insertError} = await supabase
      .from('proofs')
      .insert({user_id: user.id, task_title: taskTitle.trim(), review_status: 'pending'})
      .select('id')
      .single();
    if (insertError || !proof) throw new Error(`Could not create proof record: ${insertError?.message || 'No proof ID was returned.'}`);

    const storagePath = `${user.id}/${proof.id}.jpg`;
    const {error: uploadError} = await supabase.storage
      .from('task-proofs')
      .upload(storagePath, bytes.buffer as ArrayBuffer, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
      });
    if (uploadError) {
      await supabase.from('proofs').delete().eq('id', proof.id).eq('user_id', user.id);
      throw new Error(`Could not upload the private photo: ${uploadError.message}`);
    }

    const {error: pathError} = await supabase
      .from('proofs')
      .update({storage_path: storagePath})
      .eq('id', proof.id)
      .eq('user_id', user.id);
    if (pathError) throw pathError;

    const {data, error: reviewError} = await supabase.functions.invoke('review-proof', {
      body: {proofId: proof.id},
    });
    if (reviewError) {
      let detail = reviewError.message || 'Could not request AI review.';
      const response = (reviewError as any).context;
      if (response && typeof response.json === 'function') {
        const readable = typeof response.clone === 'function' ? response.clone() : response;
        try {
          const body = await readable.json();
          if (typeof body?.error === 'string') detail = body.error;
          else if (typeof body?.message === 'string') detail = body.message;
          else if (typeof body?.code === 'string') detail = `HTTP ${response.status}: ${body.code}`;
        } catch {
          if (typeof response.status === 'number') detail = `HTTP ${response.status}: ${detail}`;
        }
      }
      throw new Error(`AI review service: ${detail}`);
    }
    if (!data?.review) throw new Error(data?.error || 'The AI review returned no result.');
    return data.review as ProofReview;
  }

  static async latestForCurrentUser(): Promise<{taskTitle: string; photoUrl: string} | null> {
    const {data: userData} = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return null;
    const {data, error} = await supabase
      .from('proofs')
      .select('task_title,storage_path')
      .eq('user_id', user.id)
      .not('storage_path', 'is', null)
      .order('created_at', {ascending: false})
      .limit(1)
      .maybeSingle();
    if (error || !data?.storage_path) return null;
    const {data: signed, error: signedError} = await supabase.storage
      .from('task-proofs')
      .createSignedUrl(data.storage_path, 3600);
    if (signedError || !signed?.signedUrl) return null;
    return {taskTitle: data.task_title || '', photoUrl: signed.signedUrl};
  }
}
