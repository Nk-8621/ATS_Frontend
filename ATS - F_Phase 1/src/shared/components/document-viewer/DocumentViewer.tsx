import { useEffect, useState } from 'react';
import type { FileContent } from '../../services/http/http.service';
import { Banner } from '../banner/Banner';
import { Icon } from '../icon/Icon';
import { Loading } from '../loading/Loading';
import { Modal } from '../modal/Modal';

/**
 * Shows a resume or PAN copy in a large centered pop-up. PDFs and images open inside;
 * Word files cannot be shown in a browser, so they get a Download button instead.
 */
export function DocumentViewer({ title, fileName, load, onClose }: { title: string; fileName: string; load: () => Promise<FileContent>; onClose: () => void }) {
  const [file, setFile] = useState<{ url: string; type: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let active = true;
    load()
      .then((f) => {
        url = URL.createObjectURL(f.blob);
        if (active) setFile({ url, type: f.blob.type, name: f.fileName ?? fileName });
      })
      .catch((e: unknown) => active && setError(e instanceof Error ? e.message : 'Could not open the file.'));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [load, fileName]);

  const isPdf = file?.type === 'application/pdf';
  const isImage = !!file?.type.startsWith('image/');

  return (
    <Modal title={title} onClose={onClose} size="lg">
      <div className="doc-bar">
        <span className="doc-name" title={file?.name ?? fileName}>
          <Icon name="file" /> {file?.name ?? fileName}
        </span>
        {file && (
          <a className="btn o icon-text" href={file.url} download={file.name}>
            <Icon name="download" /> Download
          </a>
        )}
      </div>
      {!file && !error && <Loading text="Opening file…" />}
      {error && <Banner kind="error">{error}</Banner>}
      {file && isPdf && <iframe className="doc-frame" src={file.url} title={file.name} />}
      {file && isImage && (
        <div className="doc-image">
          <img src={file.url} alt={file.name} />
        </div>
      )}
      {file && !isPdf && !isImage && (
        <div className="doc-none">
          <p>This file type can’t be shown in the browser (Word documents open in Word).</p>
          <a className="btn" href={file.url} download={file.name}>
            Download {file.name}
          </a>
        </div>
      )}
    </Modal>
  );
}
