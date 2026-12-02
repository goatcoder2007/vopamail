import { describe, expect, it } from "vitest";
import {
  assignmentStatus,
  currentItems,
  dedupeMessages,
  flaggedCount,
  isRecentDuplicate,
  resolveRecipients,
  unreadCount,
  visibleMessages
} from "./selectors";
import type { AppState } from "./selectors";
import type { Assignment, Member, Message, Profile, Submission } from "./types";

const student: Profile = {
  uid: "ava",
  classCode: "Demo101",
  name: "Ava Chen",
  nameLower: "ava chen",
  role: "student"
};

const teacher: Profile = {
  uid: "teacher",
  classCode: "Demo101",
  name: "Teacher",
  nameLower: "teacher",
  role: "teacher"
};

const members: Member[] = [
  { uid: teacher.uid, name: teacher.name, nameLower: teacher.nameLower, role: "teacher" },
  { uid: student.uid, name: student.name, nameLower: student.nameLower, role: "student" },
  { uid: "jordan", name: "Jordan Lee", nameLower: "jordan lee", role: "student" }
];

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    profile: student,
    members,
    messages: [],
    drafts: [],
    messageFiles: [],
    fileUrls: {},
    assignments: [],
    submissions: [],
    submissionFiles: [],
    announcements: [],
    itemViews: [],
    selectedAssignmentId: null,
    selectedAnnouncementId: null,
    workFormOpen: false,
    workSaving: false,
    submissionDraftFor: null,
    submissionDraftBody: "",
    submissionDraftFiles: [],
    settings: { studentMessaging: true },
    folder: "inbox",
    filter: "all",
    query: "",
    openId: null,
    openKind: null,
    selectedStudentId: null,
    selectedClassmateId: null,
    loading: false,
    sidebarOpen: false,
    knownSections: [],
    adminOverview: null,
    selectedAdminSection: null,
    pendingOpenMessageId: null,
    pendingComposeTo: null,
    view: "list",
    offline: false,
    offlineSavedAt: null,
    ...overrides
  };
}

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: "m1",
    fromUid: teacher.uid,
    fromName: teacher.name,
    fromRole: "teacher",
    toUids: [student.uid],
    toNames: [student.name],
    ccUids: [],
    ccNames: [],
    bccUids: [],
    bccNames: [],
    subject: "Reminder",
    body: "Bring your notebook.",
    readBy: [],
    starredBy: [],
    deletedBy: [],
    moderationStatus: "clean",
    flaggedTerms: [],
    flaggedAt: null,
    createdAt: 100,
    ...overrides
  };
}

describe("selectors", () => {
  it("returns inbox messages newest first and excludes deleted and sent mail", () => {
    const state = makeState({
      messages: [
        makeMessage({ id: "old", createdAt: 100, body: "Bring your pen." }),
        makeMessage({ id: "new", createdAt: 300, subject: "Notebook check" }),
        makeMessage({ id: "deleted", createdAt: 400, deletedBy: [student.uid] }),
        makeMessage({ id: "sent", createdAt: 200, fromUid: student.uid, toUids: [teacher.uid] })
      ]
    });

    expect(currentItems(state).map((item) => item.id)).toEqual(["new", "old"]);
    expect(currentItems(makeState({ ...state, filter: "unread" })).map((item) => item.id)).toEqual([
      "new",
      "old"
    ]);
    expect(currentItems(makeState({ ...state, query: "notebook" })).map((item) => item.id)).toEqual([
      "new"
    ]);
  });

  it("counts unread messages and teacher flags", () => {
    const state = makeState({
      messages: [
        makeMessage({ id: "unread", readBy: [] }),
        makeMessage({ id: "read", readBy: [student.uid] }),
        makeMessage({ id: "deleted", readBy: [], deletedBy: [student.uid] }),
        makeMessage({
          id: "flagged",
          moderationStatus: "flagged",
          toUids: [teacher.uid],
          readBy: []
        })
      ]
    });

    expect(unreadCount(state)).toBe(1);
    expect(flaggedCount(state)).toBe(0);
    expect(flaggedCount(makeState({ ...state, profile: teacher }))).toBe(1);
  });

  it("resolves /all for teachers and blocks disabled student-to-student mail", () => {
    const teacherState = makeState({ profile: teacher });
    expect(resolveRecipients(teacherState, "/all").map((member) => member.uid)).toEqual([
      student.uid,
      "jordan"
    ]);

    const blocked = makeState({
      settings: { studentMessaging: false },
      members: [student, members[2]]
    });
    expect(() => resolveRecipients(blocked, "Jordan Lee")).toThrow(/turned off/);
    expect(() => resolveRecipients(blocked, "Teacher")).toThrow();
  });

  it("resolves recipients typed as a class email address", () => {
    const state = makeState();
    expect(resolveRecipients(state, "teacher@vopamail.com").map((member) => member.uid)).toEqual([
      teacher.uid
    ]);
    expect(resolveRecipients(state, "jordanlee@vopamail.com").map((member) => member.uid)).toEqual([
      "jordan"
    ]);
  });

  it("hides bcc details from recipients but keeps them for the sender and teacher", () => {
    const message = makeMessage({
      fromUid: teacher.uid,
      toUids: [student.uid, "jordan"],
      bccUids: ["jordan"],
      bccNames: ["Jordan Lee"],
      ccUids: ["jordan"],
      ccNames: ["Jordan Lee"]
    });

    expect(visibleMessages([message], student)[0].bccNames).toEqual([]);
    expect(visibleMessages([message], teacher)[0].bccNames).toEqual(["Jordan Lee"]);
    expect(visibleMessages([message], { ...teacher, role: "teacher" })[0].ccNames).toEqual(["Jordan Lee"]);
    const sent = makeMessage({ fromUid: student.uid, bccUids: ["jordan"], bccNames: ["Jordan Lee"] });
    expect(visibleMessages([sent], student)[0].bccNames).toEqual(["Jordan Lee"]);
  });

  it("hides identical messages sent twice within a few minutes", () => {
    const first = makeMessage({ id: "dup-1", createdAt: 1_000 });
    const second = makeMessage({ id: "dup-2", createdAt: 61_000 });
    const later = makeMessage({ id: "dup-3", createdAt: 1_000_000 });

    expect(dedupeMessages([first, second, later]).map((message) => message.id)).toEqual(["dup-3", "dup-1"]);
    expect(visibleMessages([first, second], student)).toHaveLength(1);
    expect(currentItems(makeState({ messages: [first, second] }))).toHaveLength(1);
    expect(isRecentDuplicate([first], { ...first, id: "reshoot", createdAt: 2_000 })).toBe(true);
    expect(isRecentDuplicate([first], { ...first, id: "later", createdAt: 1_000_000 })).toBe(false);
    expect(isRecentDuplicate([first], { ...first, id: "other", fromUid: "jordan", createdAt: 2_000 })).toBe(false);
  });

  it("names the field in recipient errors", () => {
    const state = makeState({ profile: teacher });
    expect(() => resolveRecipients(state, "", "Cc")).toThrow(/Cc field/);
    expect(() => resolveRecipients(state, "", "Bcc")).toThrow(/Bcc field/);
  });

  it("reports assignment status for teachers and students", () => {
    const assignment: Assignment = {
      id: "a1",
      classCode: "Demo101",
      teacherId: teacher.uid,
      title: "Essay",
      instructions: "Write an essay.",
      dueAt: Date.now() + 60_000,
      createdAt: Date.now() - 60_000
    };
    const submission: Submission = {
      id: "s1",
      assignmentId: assignment.id,
      classCode: "Demo101",
      studentId: student.uid,
      body: "Done.",
      grade: "A",
      feedback: "Nice work.",
      gradedAt: Date.now(),
      submittedAt: Date.now(),
      createdAt: Date.now()
    };

    expect(assignmentStatus(makeState({ profile: teacher }), assignment)).toEqual({
      label: "No submissions",
      tone: "muted"
    });
    expect(
      assignmentStatus(makeState({ profile: teacher, submissions: [submission] }), assignment)
    ).toEqual({ label: "1/1 graded", tone: "good" });
    expect(assignmentStatus(makeState({ submissions: [submission] }), assignment)).toEqual({
      label: "Graded",
      tone: "good"
    });
  });
});
