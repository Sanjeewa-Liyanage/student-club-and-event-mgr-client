import { z } from "zod";
export const requestCode = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
});
const password = z
  .string()
  .min(1, "Enter a password.")
  .max(128, "Use at most 128 characters.");
export const verifyCode = requestCode.extend({
  otp: z.string().regex(/^[0-9]{6}$/, "Enter exactly six digits."),
});
export const resetToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const resetPassword = requestCode
  .extend({
    reset_token: resetToken,
    new_password: password,
    new_password_confirm: password,
  })
  .refine((data) => data.new_password === data.new_password_confirm, {
    path: ["new_password_confirm"],
    message: "Passwords must match.",
  });
export const inbox =
  "If this email is linked to an eligible account, check your inbox for a six-digit code.";
export const unavailable =
  "Password recovery is temporarily unavailable. Please try again.";
