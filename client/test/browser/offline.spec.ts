import { expect, test } from "@playwright/test";

test("a player is told while the server can't be reached", async ({ page }) => {
  let serverAwake = false;
  await page.route("**/socket.io/**", (route) =>
    serverAwake ? route.continue() : route.abort()
  );
  await page.goto("/");

  const notice = page.getByText("Waking Twolet up");
  await expect(notice).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("offline.png") });

  serverAwake = true;
  await expect(notice).toBeHidden();
});
