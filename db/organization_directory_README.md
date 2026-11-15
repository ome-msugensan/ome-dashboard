# Shared college and department directory installation

This migration adds shared college and department tables and links known affiliations in Publications, Teaching Efficiency Rating, Licensure, and survey responses. It retains the original stored text and existing records.

## Before installation

Export a fresh backup of the live OME database in phpMyAdmin. The supplied export was used for testing; the live database may have changed since then.

## Database installation

Select the existing OME database in phpMyAdmin and import these files in order:

1. `organization_directory.sql`
2. `organization_directory_aliases.sql`
3. `organization_directory_link_records.sql`

The first two files may already have been imported. Rerun them because the alias file includes additional reviewed survey names. The scripts are designed to be repeatable on MariaDB. The migration and updated APIs do not require database views or CREATE VIEW permission. If an import fails, stop and retain the error message before uploading the updated website files.

## Website installation

Upload the updated `index.html`, `api.php`, `publications_api.php`, `ter_api.php`, `licensure_api.php`, `private/organization_directory.php`, `js/publications.js`, `js/ter.js`, and `js/licensure.js` to their respective existing directories. Upload the database scripts only through phpMyAdmin; they do not need to be placed in the public website directory.

Check the survey, publications, Teaching Efficiency Rating and licensure pages after uploading. Verify existing records and try adding a record using a known college or department; check outside-school affiliations separately.

## Unmatched names and historical data

Only publication records explicitly identified as MSU-General Santos or MSU-GSC are linked to the MSU-General Santos directory. Outside schools and blank schools retain their original affiliations. Survey offices and combined historical units without an explicit matching alias remain unchanged.

New Teaching Efficiency Rating records must use a college and department in the directory. For MSU-General Santos publication records, a nonblank college or department must also be in the directory. An unresolved value already on an existing record can be kept unchanged, and outside-school affiliations remain free text. Add a missing valid unit to the directory before using it for new internal records.

The supplied snapshot contained 687 faculty records, 260 publication-author records, 12 licensure programs and 1,761 survey responses. All faculty records and licensure programs matched; 14 MSU-General Santos publication-author records had a missing or unmatched college or department. They retain their original values and require review. Run `organization_directory_audit.sql` after installation to see the current live values requiring review.

If changing an existing canonical name in phpMyAdmin, keep its original name as an alias for the same ID. Do not delete organizations still referenced by records. Add or review ambiguous aliases manually; never assign outside-school affiliations based on a matching college or department name alone.
