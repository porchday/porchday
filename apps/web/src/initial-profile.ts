import {ApiError,type Content,type EncryptedEnvelope} from './api';

type Initialization = {
  read: () => Promise<{envelope?: EncryptedEnvelope | null}>;
  seal: (profile: Content) => Promise<EncryptedEnvelope>;
  save: (envelope: EncryptedEnvelope) => Promise<unknown>;
};

/** Initialize personal content once. Existing profiles and concurrent edits win. */
export async function initializeEmptyProfile(io: Initialization): Promise<boolean> {
  if ((await io.read()).envelope) return false;
  const envelope = await io.seal({displayName: '', bio: '', interests: '', status: ''});
  try {
    await io.save(envelope);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'REVISION_CHANGED') {
      // Another device or a deliberate profile edit won. Never overwrite it.
      if ((await io.read()).envelope) return false;
    }
    throw error;
  }
}
