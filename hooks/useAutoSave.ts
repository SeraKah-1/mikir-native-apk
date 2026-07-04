import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { update } from 'idb-keyval';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { HISTORY_IDB_KEY, sanitizeForFirestore } from '../services/storageService';

export const useAutoSave = () => {
  const { activeQuizId, originalQuestions } = useAppStore();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
        isFirstRender.current = false;
        return;
    }
    if (!activeQuizId || originalQuestions.length === 0) return;

    const timer = setTimeout(async () => {
      try {
        // 1. Save to Local IndexedDB
        await update(HISTORY_IDB_KEY, (val) => {
            const history = val || [];
            return history.map((item: any) => 
              String(item.id) === String(activeQuizId) ? { ...item, questions: originalQuestions, lastUpdated: new Date().toISOString() } : item
            );
        });

        // 2. Save to Cloud
        if (auth.currentUser) {
            const quizRef = doc(db, "quizzes", String(activeQuizId));
            await updateDoc(quizRef, sanitizeForFirestore({ 
                questions: originalQuestions,
                updatedAt: serverTimestamp()
            }));
        }
      } catch (err) {
        console.error("Auto-save failed:", err);
      }
    }, 3000); // 3 seconds debounce

    return () => clearTimeout(timer);
  }, [originalQuestions, activeQuizId]);
};
