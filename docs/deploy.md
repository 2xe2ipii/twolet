# Putting Twolet online

Twolet runs as one free server on [Render](https://dashboard.render.com), in Singapore. That server hands out the web page and runs the game, so the two always update together. Its settings are in `render.yaml`.

## Deploy a change

Merge a pull request to `main`. Render waits for the GitHub checks to pass, then builds and switches to the new version. Changes only to docs or tests don't start a deploy.

**A deploy ends every Room and Match**, because they live in the server's memory. Avoid merging while people are playing.

To check it worked, open the service's **Deploys** page in Render, then `/health` on the game's address. It should say `{"status":"ok"}`.

If a deploy fails, the old version keeps running.

## Undo a bad deploy

1. In Render, open **twolet**, then **Deploys**.
2. Find the last good deploy, click **Rollback**, then **Rollback to this deploy**.
3. Fix the problem on `main`.
4. Turn automatic deploys back on in **Settings**, under **Auto-Deploy**: choose **After CI Checks Pass**. A rollback turns them off.

On the free plan, Render keeps old versions for 7 days. For anything older, revert the pull request on GitHub and merge that instead.

## Read the logs

In Render, open **twolet**, then **Logs**. A healthy start ends with `SERVER RUNNING ON PORT ...`. Logs are kept for 7 days.

## What the free plan means

- After 15 minutes without traffic, the server goes to sleep. The next visitor sees Render's loading page for about a minute. Anyone who still had Twolet open sees "Waking Twolet up".
- Render can restart the server at any time, which also ends every Match.
- Traffic is limited to 5 GB a month. With no card on file, Render pauses the server until the next month instead of charging.

## Set it up from nothing

1. In Render, make sure no other service is named `twolet`, so the new one can't be mixed up with it.
2. Click **New**, then **Blueprint**, and connect the `twolet` repo. Render reads `render.yaml`.
3. Check that it lists one new free web service, then click **Deploy Blueprint**.

There are no passwords or keys to set. The region can't be changed later without making a new service.
