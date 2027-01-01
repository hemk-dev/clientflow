"use server";
import { z } from "zod";
import { changePasswordSchema, createOrgSchema, id, prefsSchema, profileSchema } from "@/lib/validation";
import { userAction } from "../action";
import * as accounts from "../services/accounts";
import * as notifications from "../services/notifications";
import * as orgs from "../services/organizations";

export const updateProfile = userAction(profileSchema, accounts.updateProfile);
export const changePassword = userAction(changePasswordSchema, accounts.changePassword);
export const savePrefs = userAction(prefsSchema, accounts.savePrefs);
export const revokeSession = userAction(z.object({ id }), accounts.revokeSession);
export const revokeOtherSessions = userAction(z.object({}), accounts.revokeOtherSessions);
export const createOrganization = userAction(createOrgSchema, orgs.createOrganization);
export const acceptInvitation = userAction(z.object({ token: z.string().max(200) }), orgs.acceptInvitation);
export const markRead = userAction(z.object({ id: id.nullable() }), notifications.markRead);
