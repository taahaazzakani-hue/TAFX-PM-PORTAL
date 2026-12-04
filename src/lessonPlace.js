// Where a lesson sits: which module, which lesson inside it, and the rest of
// that module's lessons in order.
//
// Lives on its own because the home page and the lesson page both number
// lessons, and two screens that disagree about whether something is "lesson 7"
// is worse than neither showing it.

export const byOrder = (a, b) => (a.sort_order || 0) - (b.sort_order || 0);

// A lesson can sit in a subfolder, so walk up to the module it belongs to. The
// hop limit is for a parent chain that loops back on itself — bad data should
// not hang a page a student is waiting on.
export function moduleOf(video, sections) {
  let s = sections.find((x) => x.id === video.section_id);
  for (let hops = 0; s && s.parent_id && hops < 20; hops++) {
    s = sections.find((x) => x.id === s.parent_id);
  }
  return s || null;
}

export function lessonPlace(video, sections, videos) {
  if (!video) return null;
  const courseId = video.course_id;
  const top = moduleOf(video, sections);
  const topLevel = sections.filter((s) => s.course_id === courseId && !s.parent_id).sort(byOrder);

  // The sidebar lists the module the student is in, so siblings are the
  // lessons of this section — not the whole course, which would be a scroll.
  const siblings = videos
    .filter((v) => v.section_id === video.section_id && !v.parent_video_id)
    .sort(byOrder);

  const moduleNo = top ? topLevel.findIndex((x) => x.id === top.id) + 1 : 0;
  const lessonNo = siblings.findIndex((v) => v.id === video.id) + 1;

  return {
    section: top,
    sectionTitle: top?.title || null,
    moduleNo: moduleNo > 0 ? moduleNo : null,
    lessonNo: lessonNo > 0 ? lessonNo : null,
    siblings,
  };
}

// The lesson after this one. Runs off the end of a module into the next one,
// because "Next lesson" stopping dead at a module boundary reads as broken.
export function nextLesson(video, sections, videos) {
  if (!video) return null;
  const courseId = video.course_id;
  const place = lessonPlace(video, sections, videos);
  const i = place.siblings.findIndex((v) => v.id === video.id);
  if (i >= 0 && i + 1 < place.siblings.length) return place.siblings[i + 1];

  const topLevel = sections.filter((s) => s.course_id === courseId && !s.parent_id).sort(byOrder);
  const here = place.section ? topLevel.findIndex((x) => x.id === place.section.id) : -1;
  for (let j = here + 1; j >= 0 && j < topLevel.length; j++) {
    const next = videos
      .filter((v) => v.section_id === topLevel[j].id && !v.parent_video_id)
      .sort(byOrder)[0];
    if (next) return next;
  }
  return null;
}
