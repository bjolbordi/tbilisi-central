import { useCallback } from 'react';
import { useToast } from '../../app/ToastProvider.js';
import { uploadFile } from '../../lib/api.js';
import { t, firstErrorText } from '../../lib/i18n.js';

// const upload = useUploader();   const added = await upload(files);
// Sends the files one after another and says how it went: a line when it starts, one for each
// file the server refused (by name, with the reason) or already had, and the count at the end.
// Resolves with the media records that are now in the library.
export function useUploader() {
  const toast = useToast();
  return useCallback(async (files, { archive = false } = {}) => {
    toast(t('uploading', { n: files.length }));
    const done = [];
    for (const file of files) {
      try {
        const doc = await uploadFile(file, { archive });
        done.push(doc);
        if (doc.duplicate) toast(`${t('alreadyUploaded')}: ${file.name}`, 'ok');
      } catch (err) {
        toast(`${t('uploadFailed', { name: file.name })}. ${firstErrorText(err)}`, 'bad', 6000);
      }
    }
    if (done.length) toast(t('uploaded', { n: done.length }));
    return done;
  }, [toast]);
}
