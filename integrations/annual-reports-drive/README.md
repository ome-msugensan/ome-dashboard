# Annual Reports Drive integration

The website uses the existing OME login and database for library metadata. The Google Apps Script separately accesses the annual-reports Drive folder as the Google user accessing the web app. The website's administrator role does not grant Google Drive access.

## Apply the manager update

1. In the existing Apps Script project, update the `Manager` HTML file from `Manager.html`. Keep the existing `Code.gs`, `Catalog.html`, folder ID, and other project settings unless intentionally changing them.
2. Deploy the revised project as a new version of the **existing** web app deployment. Configure it to execute as the user accessing the web app. Verify that the intended administrators can open it under the organization's Google Workspace policy.
3. The reader lists reports saved in OME. Share those PDFs as **Anyone with the link → Viewer** so readers can open them without Google sign-in. Uploading a PDF or moving it to trash requires a Google account with folder edit access.
4. Test the reader with an OME viewer account in a browser signed out of Google. Test uploads separately with an OME administrator and a Google account with folder edit access.

The 50 MB upload limit is separate from Google Drive preview limitations. Use **Open in Google Drive** if a preview is unavailable. Google Drive may show an intermediate page when downloading a large PDF.

Uploads made through OME add the report to the saved library. Editing the title or year updates the OME entry. The Drive manager’s **Move to trash** action removes the file from Drive and removes its saved entry from OME.
