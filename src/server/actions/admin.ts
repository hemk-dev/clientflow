"use server";
import { z } from "zod";
import { id, orgStatusSchema, planSchema } from "@/lib/validation";
import { adminAction } from "../action";
import * as admin from "../services/admin";

export const setOrganizationStatus = adminAction(orgStatusSchema, admin.setOrganizationStatus);
export const setUserDisabled = adminAction(z.object({ id, disabled: z.boolean() }), admin.setUserDisabled);
export const updatePlan = adminAction(planSchema, admin.updatePlan);
