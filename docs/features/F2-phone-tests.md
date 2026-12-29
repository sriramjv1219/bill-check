# F2: the tests on a real phone, step by step

These are the tests of S35. They need two Android phones: an ordinary one, and one with 4 GB of memory or less. No cable is needed. All bills in these tests are made up. **Never use a real bill here.**

## 1. Put the branch online, privately

1. **Check one setting first.** In Vercel, open the project, then Settings, then Environments, then Production. The branch there must be `main`. If it is `f2-add-a-bill`, stop: a push would change the live site.
2. **Push the branch.** The repository is public, so anyone can then read the code of this branch.

   ```bash
   git push -u origin f2-add-a-bill
   ```

3. **Wait for the build.** In Vercel, open Deployments. The new one must say **Preview**, not Production.
4. **Get a link for the phones.** Preview pages usually ask for a Vercel sign-in. Open the deployment, tap Share, and make a link that opens without a sign-in. Send it to the phones.

## 2. Open the test page

Open the link in **Chrome** on the phone. When the start page is there, change the address so that `/phone-test` comes straight after `.vercel.app`, with nothing behind it.

If it says that the page does not exist, check in Vercel under Settings, Environment Variables, that "Automatically expose System Environment Variables" is on, and deploy again. The live site never has this page.

## 3. Do the tests

Do them in this order on the ordinary phone, then on the other one. Each test has its steps on the page.

| Test                            | Criterion | Time                           | You need                                    |
| ------------------------------- | --------- | ------------------------------ | ------------------------------------------- |
| Speed                           | S35.1     | About 5 minutes                | Nothing. The phone draws the pages          |
| Camera, 10 times                | S35.2     | About 5 minutes                | Any printed page, but not of a real bill    |
| 10 pages                        | S35.3     | Up to 10 minutes               | Mobile data, about 20 MB                    |
| 20 pages                        | S35.4     | Up to 20 minutes               | A charged phone, unplugged                  |
| Another app and a locked screen | S35.5     | About 15 minutes               | Nothing                                     |
| Slow connection                 | S35.6     | About 4 minutes                | Wi-Fi. The page slows the download to 3G    |
| Faster ways                     | S35.1     | About 2 minutes for each photo | 3 photos of the printed test pages, or none |
| PDF bill                        | None      | About 1 minute                 | Nothing. The phone makes the PDF            |
| Scanned PDF                     | None      | About 3 minutes                | Nothing. The phone makes the PDF            |

- **Which pages:** use the photos of the printed test pages if you have them. Otherwise tap "Add made-up pages" in the black strip. The phone then draws pages as large as camera photos. Results with real photos count for more.
- **Faster ways** reads the same pages in 4 ways, one after the other: with 1 thread and with 4, first with one reader after the other, then with both at once. It is there to choose from. The app itself still reads in the first way.
- **The two PDF tests:** a bill from billing software holds its text, so the phone reads it without the photo readers. A scanned PDF holds only pictures, so each page takes as long as a photo. Tap "Add made-up PDF" in the black strip, or choose a made-up PDF that is on the phone.
- **When a test is over,** tap "Finish" in the black strip. The page then shows PASSED, NOT PASSED or NOT TESTED for each mark.
- **If the phone closes the page,** open the link again with `/phone-test`. The test that was still on is shown there, and you can go on or end it.
- **If Speed says that a page takes far longer than 45 seconds,** stop there and send that result first.
- **Once, open the link from inside WhatsApp too,** and read one photo. Browsers inside other apps can behave differently.

## 4. Send the results

Tap "Copy all results" and paste the text into a message. It holds times, counts and what the browser says about the phone, such as its model. It holds nothing of a bill, and the page sends nothing by itself.

Also write down whether the phone got hot, and what went wrong if a test stopped.

## 5. The 20 photos (S35.8)

1. Print `photo-test/print-these-10-pages.pdf`. The folder is next to this repository.
2. Photograph each page once in good light, and once in a hurry.
3. Put them in `photo-test/photos/1-good-light` and `photo-test/photos/2-hurried`, as JPEG, 10 in each. The names do not matter.
4. On the computer, from the repository root:

   ```bash
   npm run photo-test -- ../photo-test
   ```

It starts only with 10 photos in each folder, and saves nothing if one cannot be read. It keeps the first result in `docs/features/F2-photo-test-first-result.md`. It never replaces that file, because only the first result, before any tuning, is honest.

## What these tests cannot show

- **Memory is what the browser tells.** It rounds the phone's memory, and it can leave out part of what is used. With 4 threads it tells nothing.
- **While a test runs, the app is sent with two extra headers,** so that memory can be measured. Families do not get these. Nothing else of the app is different, except the 4-minute limit in "20 pages" and "Another app", and the download in "10 pages" and "Slow connection".
- **The slow connection is imitated** for the reading tools only: 1.6 megabits a second.
