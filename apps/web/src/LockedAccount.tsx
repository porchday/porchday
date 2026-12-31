import React, { useRef, useState } from "react";
import { del, get, items, type Json, type Member } from "./api";
import { Alert, Button, Field, useAction } from "./ui";
import { signOutSafely } from "./logout";
import { DeletionUnconfirmedError, requestAccountDeletion } from "./account-deletion";

/** Switching accounts clears this session and its saved device keys first. */
export function LockedAccount({member}: {member:Member;onAccountDeleted?:()=>Promise<void>}) {
  const action=useAction();
  const leave=(destination:string)=>action.run(async()=>{await signOutSafely();location.assign(destination);});
  return <nav className="auth-bottom auth-navigation locked-account" aria-label="Account navigation">
    <span>Signed in as <strong>@{member.handle}</strong> <button type="button" className="auth-footer-action" disabled={action.busy} onClick={()=>leave('/login')}>Use another account</button></span>
    <div className="auth-secondary-links">
      <button type="button" className="auth-footer-action" disabled={action.busy} onClick={()=>leave('/login')}>Sign out</button><span aria-hidden="true">·</span>
      <button type="button" className="auth-footer-action" disabled={action.busy} onClick={()=>leave('/join')}>Join Porchday</button><span aria-hidden="true">·</span>
      <a href="/account-help">Account help</a>
    </div>
    <Alert>{action.error}</Alert>
  </nav>;
}

/** Account deletion remains available without possessing encryption keys. */
export function LockedAccountDeletion({onAccountDeleted}:{onAccountDeleted:()=>Promise<void>}) {
  const action = useAction();
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [groups, setGroups] = useState<Json[]>([]);
  const [deletionUnconfirmed, setDeletionUnconfirmed] = useState(false);
  const deletionAttempt = useRef(false);
  return (
    <section className="form-stack">
      <details
        open={deleting}
        onToggle={(e) => setDeleting(e.currentTarget.open)}
      >
        <summary>Delete this account without unlocking</summary>
        <div className="form-stack">
          <p>
            Deletion removes your encrypted content and connections. It cannot
            be undone. Unlock your content before exporting it.
            Transfer or delete groups you own before deleting your
            account.
          </p>
          <Button
            variant="outline compact"
            busy={action.busy}
            onClick={() =>
              action.run(async () =>
                setGroups(items(await get("/owned-groups"))),
              )
            }
          >
            Check groups I own
          </Button>
          {groups.map((group) => (
            <div className="member-row" key={group.id}>
              <span className="member-info">
                Owned group <small>{group.id}</small>
              </span>
              <Button
                variant="danger compact"
                onClick={() => {
                  if (
                    window.confirm(
                      "Permanently delete this group and its contents?",
                    )
                  )
                    action.run(async () => {
                      await del(`/groups/${group.id}`);
                      setGroups((old) => old.filter((g) => g.id !== group.id));
                    });
                }}
              >
                Delete group
              </Button>
            </div>
          ))}
          <Field
            label="Type DELETE to confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            autoComplete="off"
          />
          <Button
            variant="danger"
            disabled={confirmText !== "DELETE" || deletionUnconfirmed || groups.length > 0}
            busy={action.busy}
            onClick={() =>
              action.run(async () => {
                if (deletionAttempt.current) return;
                deletionAttempt.current = true;
                try { await requestAccountDeletion(); }
                catch (error) {
                  if (error instanceof DeletionUnconfirmedError) setDeletionUnconfirmed(true);
                  else deletionAttempt.current = false;
                  throw error;
                }
                await onAccountDeleted();
              })
            }
          >
            Permanently delete my account
          </Button>
          {action.busy && <p role="status">Submitting your deletion request…</p>}
          <p className="small-copy">
            Requires a recent sign-in. A security hold can temporarily pause
            deletion while ownership is reviewed.
          </p>
        </div>
      </details>
      <Alert>{action.error}</Alert>
    </section>
  );
}
