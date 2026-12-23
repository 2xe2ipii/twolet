import { expect } from "@playwright/test";
import { test } from "./player.ts";

test("A player with a blocked name has to pick another", async ({
  openPlayers,
}) => {
  const [ada] = await openPlayers("Ada");
  const nameBox = ada.page.getByLabel("Your Name", { exact: true });
  const warning = ada.page.getByRole("alert");

  await nameBox.fill("r3tard");
  await expect(warning).toHaveText("Pick another name");
  await ada.screenshot("name-blocked");
  await ada.click("Create Room pick a mode · get a code");
  await expect(ada.page.getByRole("dialog")).toBeHidden();

  // The name is saved, so it has to be blocked on the next visit too.
  await ada.page.reload();
  await expect(warning).toHaveText("Pick another name");

  await nameBox.fill("Ada");
  await expect(warning).toBeHidden();
  await ada.page
    .getByRole("button", { name: "Create Room pick a mode · get a code" })
    .click();
  await expect(ada.page.getByRole("dialog")).toBeVisible();
});
