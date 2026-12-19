import { z } from "zod";
export const positive = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().positive());
export const roles = z.enum(["ADMIN", "COORDINATOR", "STUDENT"]);
export type Role = z.infer<typeof roles>;
export const paging = z.object({
  search: z.string().trim().optional(),
  role: roles.optional(),
  is_active: z.enum(["true", "false"]).optional(),
  page: positive.default(1),
  page_size: positive.pipe(z.number().max(100)).default(20),
});
export const account = z.object({
  id: z.int().positive(),
  username: z.string(),
  email: z.string(),
  full_name: z.string().nullish(),
  role: roles,
  is_active: z.boolean(),
  last_login: z.string().nullable(),
});
export const detail = account.extend({
  first_name: z.string(),
  last_name: z.string(),
  is_staff: z.boolean(),
  date_joined: z.string(),
});
export type Row = z.infer<typeof account>;
export type User = z.infer<typeof detail>;
export const changes = z.union([
  z.strictObject({ role: roles }),
  z
    .strictObject({
      email: z.email(),
      first_name: z.string(),
      last_name: z.string(),
    })
    .partial()
    .refine((v) => Object.keys(v).length > 0),
  z.strictObject({ is_active: z.literal(true) }),
  z.strictObject({ is_staff: z.boolean() }),
]);
const required = z.string().min(1);
export const profile = z.object({
  registration_number: required,
  full_name: required,
  faculty: required,
  degree_programme: required,
  academic_year: z.int().positive(),
  phone_number: required,
});
export const registration = z.object({
  username: required,
  email: z.email(),
  password: required,
  password_confirm: required,
  profile,
});
const base = registration.omit({ profile: true }).extend({
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  is_active: z.boolean().default(true),
});
export const createUser = z
  .discriminatedUnion("role", [
    base.extend({ role: z.literal("STUDENT"), profile }),
    base.extend({ role: z.enum(["ADMIN", "COORDINATOR"]) }),
  ])
  .refine((v) => v.password === v.password_confirm, {
    path: ["password_confirm"],
  });
export const passwords = z
  .strictObject({
    old_password: required,
    new_password: required,
    new_password_confirm: required,
  })
  .refine((v) => v.new_password === v.new_password_confirm, {
    path: ["new_password_confirm"],
  });
export function queryFor(options: z.infer<typeof paging>) {
  const q = new URLSearchParams({
    page: String(options.page),
    page_size: String(options.page_size),
  });
  for (const key of ["search", "role", "is_active"] as const) {
    const value = options[key];
    if (value) q.set(key, value);
  }
  return "?" + q;
}
export const profileLabels = {
  full_name: "Full name",
  registration_number: "Registration number",
  faculty: "Faculty",
  degree_programme: "Degree programme",
  academic_year: "Academic year",
  phone_number: "Phone number",
};

export const limits = {
  registration_number: 50,
  full_name: 255,
  faculty: 150,
  degree_programme: 150,
  phone_number: 30,
};
const field = (max: number) => z.string().trim().min(1).max(max);
export const profileInput = profile
  .extend({
    registration_number: field(limits.registration_number),
    full_name: field(limits.full_name),
    faculty: field(limits.faculty),
    degree_programme: field(limits.degree_programme),
    phone_number: field(limits.phone_number),
  })
  .strict();
export const adminProfile = profileInput.extend({
  user_id: z.int().positive(),
});
export const profilePatch = profileInput
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const savedProfile = adminProfile.extend({ id: z.int().positive() });
export type Profile = z.infer<typeof profile>;
export type SavedProfile = z.infer<typeof savedProfile>;
export const pagination = z.object({
  count: z.int().nonnegative(),
  page: z.int().positive(),
  page_size: z.int().positive(),
  total_pages: z.int().nonnegative(),
});
