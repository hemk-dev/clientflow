/** Starting plans. After the first run they live in the database and are edited in Platform admin. */
const GB = 1024;
export const DEFAULT_PLANS = [
  { key: "free", name: "Solo", description: "For one person getting organized.", position: 0, monthlyCents: 0, yearlyCents: 0, trialDays: 0, maxMembers: 1, maxClients: 3, maxProjects: 3, maxStorageMb: 500,
    features: ["Client portal", "Kanban board and milestones", "Invoices with online payment", "Financial reports"] },
  { key: "studio", name: "Studio", description: "For small teams with a steady client list.", position: 1, monthlyCents: 2900, yearlyCents: 29000, trialDays: 14, maxMembers: 10, maxClients: 50, maxProjects: 50, maxStorageMb: 50 * GB,
    features: ["Everything in Solo", "Roles and permissions for your team", "Workload and productivity reports"] },
  { key: "agency", name: "Agency", description: "For agencies running many accounts.", position: 2, monthlyCents: 7900, yearlyCents: 79000, trialDays: 0, maxMembers: null, maxClients: null, maxProjects: null, maxStorageMb: 500 * GB,
    features: ["Everything in Studio", "No cap on people, clients or projects"] },
];
