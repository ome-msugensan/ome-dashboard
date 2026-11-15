# Annual Reports Drive integration

The website uses the existing OME login and database for library metadata. The Google Apps Script separately accesses the annual-reports Drive folder as the Google user accessing the web app. The website's administrator role does not grant Google Drive access.

## Apply the manager update

1. In the existing Apps Script project, update the `Manager` HTML file from `Manager.html`. Keep the existing `Code.gs`, `Catalog.html`, folder ID, and other project settings unless intentionally changing them.
2. Deploy the revised project as a new version of the **existing** web app deployment. Configure it to execute as the user accessing the web app. Verify the deployment's access setting is appropriate for intended readers under the organization's Google Workspace policy.
3. A person reading reports needs permission to run the deployment, access the Drive folder/catalog, and view the files. An OME administrator uploading or moving a PDF to trash also needs edit access to the Drive folder. Google and OME access are separate.
4. Test with an authorized reader and administrator, and also with an account that lacks Drive permission. Verify that the library can connect, the upload progress and result are shown, and Drive previews/open/download honor the actual sharing settings. A browser may block embedded sign-in; use the provided sign-in link and retry.

The 50 MB upload limit is separate from Google Drive preview limitations. A PDF can be uploaded successfully but still be too large for the Google preview. Opening or downloading may require sign-in, and Google Drive may show an intermediate page for a download.

When a connection fails, the website displays any saved OME entries as a fallback; those entries may not represent the latest folder contents. Retrying reloads the live catalog. Metadata editing changes only the saved title and year; it does not rename, replace, or trash the Drive file. Moving a file to trash in the manager affects all Drive users and is distinct from removing a saved library entry.
