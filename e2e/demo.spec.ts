import { expect, test, type Page } from "@playwright/test";

const classCode = "E2E101";

type SignInOptions = {
  name: string;
  password: string;
  teacher?: boolean;
};

async function signIn(page: Page, options: SignInOptions) {
  await page.goto("/?demo=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.getByLabel("Class code").fill(classCode);
  await page.getByLabel("Your name").fill(options.name);
  await page.getByLabel("Password", { exact: true }).fill(options.password);
  if (options.teacher) {
    await page.locator("#signInForm label").filter({ hasText: "Teacher" }).click();
  }
  await page.getByRole("button", { name: "Open mailbox" }).click();
  await expect(page.locator("#appShell")).toBeVisible();
}

test("password visibility toggle switches input type and icon", async ({ page }) => {
  await page.goto("/?demo=1");
  const password = page.getByLabel("Password", { exact: true });

  await expect(password).toHaveAttribute("type", "password");
  await expect(page.locator(".password-toggle .eye-open")).toBeVisible();
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(page.locator(".password-toggle .eye-closed")).toBeVisible();
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");
});

test("student can sign in, open a message, and send a new one", async ({ page }) => {
  await signIn(page, { name: "Ava Chen", password: "student123" });

  await expect(page.getByRole("button", { name: /Inbox 2/ })).toBeVisible();
  await page.getByRole("button", { name: /Reminder: bring your notebook/ }).click();
  await expect(page.getByRole("heading", { name: "Reminder: bring your notebook" })).toBeVisible();

  await page.getByRole("button", { name: "Compose" }).click();
  await page.getByRole("textbox", { name: "To" }).fill("Teacher");
  await page.getByRole("textbox", { name: "Subject" }).fill("Smoke test");
  await page.getByRole("textbox", { name: "Message" }).fill("This is an end-to-end smoke test.");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(page.getByRole("alertdialog")).toContainText("Message sent");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.getByRole("button", { name: /Smoke test/ }).first()).toBeVisible();
});

test("student can drag, preview, set, and remove a profile photo", async ({ page }) => {
  await signIn(page, { name: "Jordan Lee", password: "student123" });
  const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";

  await expect(page.locator("#userAvatar img")).toHaveCount(0);
  await page.evaluate((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "dropped.png", { type: "image/png" }));
    const avatar = document.querySelector("#userAvatar");
    if (!avatar) throw new Error("Avatar not found");
    for (const type of ["dragenter", "dragover", "drop"]) {
      avatar.dispatchEvent(new DragEvent(type, { bubbles: true, dataTransfer: transfer }));
    }
  }, pngBase64);
  await expect(page.locator("#avatarPreview img")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save photo" })).toBeVisible();
  await page.locator("#avatarCancelBtn").click();
  await expect(page.locator("#avatarPreview img")).toHaveCount(0);

  await page.locator("#avatarInput").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(page.locator("#avatarPicker .avatar-error")).toContainText("PNG, JPG, WEBP, or GIF");
  await page.locator("#avatarInput").setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: Buffer.from(pngBase64, "base64") });
  await expect(page.locator("#avatarPreview img")).toHaveAttribute("src", /^data:image\/jpeg/);
  await page.getByRole("button", { name: "Save photo" }).click();
  await expect(page.locator("#userAvatar img")).toHaveAttribute("src", /^data:image\/jpeg/);
  await expect(page.locator(".message-row .avatar img").first()).toBeVisible();
  await page.getByRole("button", { name: "OK", exact: true }).click();

  await page.locator("#userAvatar").click();
  await page.locator("#avatarRemoveBtn").click();
  await expect(page.locator("#userAvatar img")).toHaveCount(0);
});

test("teacher dashboard, roster, and assignments load", async ({ page }) => {
  await signIn(page, { name: "Teacher", password: "teacher123", teacher: true });
  await expect(page.locator("#sectionSwitcher")).toHaveCount(0);

  await page.getByRole("button", { name: "All sections" }).click();
  await expect(page.getByText("Section overview")).toBeVisible();
  await expect(page.getByRole("heading", { name: classCode })).toBeVisible();

  await page.getByRole("button", { name: "Class roster" }).click();
  await expect(page.getByRole("heading", { name: "Class roster", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Add a student" })).toBeVisible();

  await page.getByRole("button", { name: "Assignments" }).click();
  await expect(page.getByRole("heading", { name: "Create an assignment" })).toBeVisible();
});

test("supports deep links and browser history", async ({ page }) => {
  await signIn(page, { name: "Ava Chen", password: "student123" });

  await page.goto("/mail/inbox/item/demo-message-2?demo=1");
  await expect(page.getByRole("heading", { name: "Reminder: bring your notebook" })).toBeVisible();
  expect(await page.locator("#sidebar .school-mark img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/mail\/inbox\?demo=1/);

  await page.getByRole("button", { name: "Assignments" }).click();
  await expect(page).toHaveURL(/\/mail\/assignments/);

  await page.getByRole("button", { name: "Announcements" }).click();
  await expect(page).toHaveURL(/\/mail\/announcements/);
});
