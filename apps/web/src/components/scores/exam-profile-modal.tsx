"use client";

import { useStudy } from "../study-provider";
import { Modal } from "../ui";
import { SubjectProfileFields } from "./subject-profile-panel";

export function ExamProfileModal() {
  const { state, examProfileOpen, setExamProfileOpen } = useStudy();

  return (
    <Modal
      open={examProfileOpen}
      onClose={() => setExamProfileOpen(false)}
      title="选科与高考目标"
      subtitle="按所在省份新高考模式设置 6 门考试科目、赋分规则与目标总分，成绩分析将据此计算。"
      maxWidth="max-w-3xl"
    >
      {examProfileOpen ? (
        <SubjectProfileFields
          initialProfile={state.examProfile}
          onSaved={() => setExamProfileOpen(false)}
          onCancel={() => setExamProfileOpen(false)}
        />
      ) : null}
    </Modal>
  );
}
