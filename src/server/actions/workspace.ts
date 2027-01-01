"use server";
import { z } from "zod";
import * as v from "@/lib/validation";
import { orgAction } from "../action";
import * as clients from "../services/clients";
import * as comments from "../services/comments";
import * as files from "../services/files";
import * as invoices from "../services/invoices";
import * as orgs from "../services/organizations";
import * as projects from "../services/projects";
import * as stripe from "../services/stripe-billing";
import * as tasks from "../services/tasks";

const byId = z.object({ id: v.id });
const archive = z.object({ id: v.id, archived: z.boolean() });
const edit = <S extends z.ZodType>(values: S) => z.object({ id: v.id, values });
const save = <S extends z.ZodType>(values: S) => z.object({ id: v.id.nullable(), values });

export const updateOrganization = orgAction("org:manage", v.orgSettingsSchema, orgs.updateOrganization);
export const inviteMember = orgAction("team:manage", v.inviteSchema, orgs.inviteMember);
export const inviteClientUser = orgAction("clients:manage", v.inviteClientSchema, orgs.inviteClientUser);
export const revokeInvitation = orgAction("staff", byId, orgs.revokeInvitation);
export const updateMember = orgAction("team:manage", v.memberSchema, orgs.updateMember);
export const removeMember = orgAction("staff", byId, orgs.removeMember);

export const createClient = orgAction("clients:manage", v.clientSchema, clients.createClient);
export const updateClient = orgAction("clients:manage", edit(v.clientSchema), clients.updateClient);
export const setClientArchived = orgAction("clients:manage", archive, clients.setClientArchived);
export const deleteClient = orgAction("clients:manage", byId, clients.deleteClient);
export const addInteraction = orgAction("clients:manage", v.interactionSchema, clients.addInteraction);
export const deleteInteraction = orgAction("clients:manage", byId, clients.deleteInteraction);

export const createProject = orgAction("projects:manage", v.projectSchema, projects.createProject);
export const updateProject = orgAction("projects:manage", edit(v.projectSchema), projects.updateProject);
export const setProjectArchived = orgAction("projects:manage", archive, projects.setProjectArchived);
export const setProjectMember = orgAction("projects:manage", z.object({ projectId: v.id, userId: v.id, on: z.boolean() }), projects.setProjectMember);
export const saveMilestone = orgAction("projects:manage", save(v.milestoneSchema), projects.saveMilestone);
export const toggleMilestone = orgAction("projects:manage", z.object({ id: v.id, done: z.boolean() }), projects.toggleMilestone);
export const deleteMilestone = orgAction("projects:manage", byId, projects.deleteMilestone);
export const saveDeliverable = orgAction("projects:manage", save(v.deliverableSchema), projects.saveDeliverable);
export const submitDeliverable = orgAction("tasks:manage", byId, projects.submitDeliverable);
export const deleteDeliverable = orgAction("projects:manage", byId, projects.deleteDeliverable);
export const reviewDeliverable = orgAction("any", v.reviewSchema, projects.reviewDeliverable);

export const createTask = orgAction("tasks:manage", v.taskSchema, tasks.createTask);
export const updateTask = orgAction("tasks:manage", edit(v.taskSchema), tasks.updateTask);
export const moveTask = orgAction("tasks:manage", v.moveTaskSchema, tasks.moveTask);
export const deleteTask = orgAction("tasks:manage", byId, tasks.deleteTask);
export const addSubtask = orgAction("tasks:manage", z.object({ taskId: v.id, title: z.string().trim().min(1, "Name the subtask").max(200) }), tasks.addSubtask);
export const toggleSubtask = orgAction("tasks:manage", z.object({ id: v.id, done: z.boolean() }), tasks.toggleSubtask);
export const deleteSubtask = orgAction("tasks:manage", byId, tasks.deleteSubtask);
const dependency = z.object({ taskId: v.id, dependsOnId: v.id });
export const addDependency = orgAction("tasks:manage", dependency, tasks.addDependency);
export const removeDependency = orgAction("tasks:manage", dependency, tasks.removeDependency);
export const logTime = orgAction("tasks:manage", v.timeSchema, tasks.logTime);
export const deleteTime = orgAction("tasks:manage", byId, tasks.deleteTime);

export const addComment = orgAction("any", v.commentSchema, comments.addComment);
export const deleteComment = orgAction("any", byId, comments.deleteComment);
export const startUpload = orgAction("any", v.uploadSchema, files.startUpload);
export const finishUpload = orgAction("any", byId, files.finishUpload);
export const deleteFile = orgAction("any", byId, files.deleteFile);
export const setFileShared = orgAction("files:manage", z.object({ id: v.id, shared: z.boolean() }), files.setFileShared);

export const createInvoice = orgAction("invoices:manage", v.invoiceSchema, invoices.createInvoice);
export const updateInvoice = orgAction("invoices:manage", edit(v.invoiceSchema), invoices.updateInvoice);
export const sendInvoice = orgAction("invoices:manage", byId, invoices.sendInvoice);
export const voidInvoice = orgAction("invoices:manage", byId, invoices.voidInvoice);
export const deleteInvoice = orgAction("invoices:manage", byId, invoices.deleteInvoice);
export const recordPayment = orgAction("invoices:manage", v.paymentSchema, invoices.recordPayment);
export const payInvoice = orgAction("any", byId, stripe.payInvoice);

export const connectStripe = orgAction("org:manage", z.object({}), stripe.connectStripe);
export const changePlan = orgAction("billing:manage", z.object({ planKey: z.string().max(40), interval: z.enum(["MONTH", "YEAR"]) }), stripe.changePlan);
export const setCancel = orgAction("billing:manage", z.object({ cancel: z.boolean() }), stripe.setCancel);
export const billingPortal = orgAction("billing:manage", z.object({}), stripe.billingPortal);
