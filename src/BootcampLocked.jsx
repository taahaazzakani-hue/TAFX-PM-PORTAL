/**
 * What stands in for a bootcamp course now that it is closed. The lessons
 * are not listed at all — a locked list invites clicking at each row and
 * finding the same wall.
 */
export default function BootcampLocked({ onOpen }) {
  return (
    <div className="empty" style={{ padding: '56px 28px' }}>
      <div className="big serif">The bootcamp has finished</div>
      <div style={{ maxWidth: 430, margin: '10px auto 0', lineHeight: 1.55 }}>
        These lessons are closed now that the December bootcamp has ended.
        The work continues inside Private Mentorship — daily classes, both
        sessions, and more than one entry model.
      </div>
      <button className="btn" style={{ width: 'auto', padding: '11px 22px', marginTop: 20 }} onClick={onOpen}>
        See what Private Mentorship covers
      </button>
    </div>
  );
}
