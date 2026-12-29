import React,{useState} from 'react';
import {post,type SocialObject,type Content,type EncryptedEnvelope} from './api';
import {useVault} from './vault';
import {Alert,Button,Modal,useAction} from './ui';
export function ReportDialog({
  row,
  content,
  onClose,
  returnFocusRef,
}: {
  row: Pick<SocialObject,"id"|"author_id">;
  content: Content | null;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const vault = useVault();
  const [reason, setReason] = useState("harassment");
  const [description, setDescription] = useState("");
  const [disclose, setDisclose] = useState(false);
  const [done, setDone] = useState(false);
  const action = useAction();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await action.run(async () => {
      let evidence: EncryptedEnvelope | undefined;
      if (disclose) {
        evidence = await vault.seal(
          {
            selectedText: content?.text || "",
            description,
            sourceId: row.id,
            sourceAuthorId: row.author_id,
          },
          { kind: "report", audience: "moderators", parentId: row.id },
        );
      }
      await post("/reports", {
        target_member: row.author_id,
        target_id: row.id,
        reason,
        evidence_envelope: evidence || null,
        evidence_disclosed: !!evidence,
      });
      setDone(true);
    });
  }
  return (
    <Modal
      title="Tell us what’s wrong"
      onClose={onClose}
      returnFocusRef={returnFocusRef}
    >
      {done ? (
        <>
          <Alert success>
            Your report was received. A moderator can review the information you
            chose to share.
          </Alert>
          <Button variant="primary" autoFocus onClick={onClose}>
            Done
          </Button>
        </>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <p>
            Reporting shares information with authorized moderators. They cannot
            otherwise read private content.
          </p>
          <label className="field">
            <span>What’s the concern?</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="harassment">Harassment or threats</option>
              <option value="agent">An AI agent or automated account</option>
              <option value="impersonation">Impersonation</option>
              <option value="spam">Spam or commercial promotion</option>
              <option value="safety">Safety or exploitation</option>
              <option value="other">Something else</option>
            </select>
          </label>
          <label className="field">
            <span>Anything else?</span>
            <textarea data-diagnostic-input="social-text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Do not include passwords, recovery secrets, or other people’s private details."
            />
          </label>
          {
            <label className="check-field">
              <input
                type="checkbox"
                checked={disclose}
                onChange={(e) => setDisclose(e.target.checked)}
              />
              <span>
                Disclose my description and any readable selected text,
                encrypted for moderators.
              </span>
            </label>
          }
          <div className="report-preview">
            <strong>What will be shared</strong>
            <p>
              Category, the content reference, author reference, and your
              reporter identity.
              {!disclose &&
                " Your description is not sent unless you choose to disclose encrypted evidence."}
            </p>
            {disclose && (
              <blockquote>{String(content?.text || "(No text)")}</blockquote>
            )}
            <small>
              Photos, unrelated comments, and other private content are not
              included.
            </small>
          </div>
          <Alert>{action.error}</Alert>
          <Button variant="primary" busy={action.busy}>
            Send report
          </Button>
        </form>
      )}
    </Modal>
  );
}
