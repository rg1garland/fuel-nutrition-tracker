import { create } from 'zustand';
import type { Plan } from '../core/plans';

/** The signed-in person's plan. Everyone is on Free until accounts and billing are rebuilt (stage 3). */
export const usePlanStore = create<{ plan: Plan; setPlan: (p: Plan) => void }>((set) => ({ plan: 'free', setPlan: (plan) => set({ plan }) }));
export const usePlan = () => usePlanStore((s) => s.plan);
