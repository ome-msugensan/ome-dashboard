-- OME quarterly infrastructure reports. Source: MSU-GSC eRPMES Form 2, 2026 Q2 and Q3.
SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS infrastructure_reports (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 period CHAR(7) NOT NULL, code VARCHAR(100) NOT NULL DEFAULT '', title VARCHAR(180) NOT NULL,
 start_dates TEXT NOT NULL, end_dates TEXT NOT NULL, fund_source TEXT NOT NULL, funding_agency TEXT NOT NULL,
 project_cost DECIMAL(15,2), appropriations DECIMAL(15,2), allotment DECIMAL(15,2),
 obligations DECIMAL(15,2), disbursements DECIMAL(15,2), target DECIMAL(6,2), actual DECIMAL(6,2),
 indicators TEXT NOT NULL, jobs_m INT UNSIGNED, jobs_f INT UNSIGNED,
 remarks TEXT NOT NULL, status VARCHAR(100) NOT NULL DEFAULT '', nro_remarks TEXT NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1, UNIQUE KEY period_project (period,title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS infrastructure_imports (
 batch VARCHAR(64) PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
START TRANSACTION;
INSERT IGNORE INTO infrastructure_imports VALUES ('form2-2026-q2-q3-v1');
SET @load_infrastructure = ROW_COUNT();
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', '', 'Construction of Senior High School Faculty Building', 'February 24, 2025', 'June 23, 2025', 'Others - STF', 'MSU-GSC', '3914417.32', '4499994.96', '4499670.22', '4499670.22', '4499670.22', '100.0', '100.0', '[{"name": "4 rooms and two comfort rooms", "end_target": "0", "target": "0", "actual": "0"}]', '0', '0', 'August 8, 2025', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', '', 'Retrofitting of Academic Building (Siguel)', 'June 9, 2025', 'October 30, 2025', 'Official Development Assistance (ODA)', '', '4506632.36', '4990641.05', '4505632.36', '4363289.78', '4089271.30', '100.0', '96.6', '[]', '0', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', '', 'Retrofitting of Academic Building (CSSH)', 'February 5, 2025', 'August 31, 2025', 'Official Development Assistance (ODA)', '', '2151298.40', '2395331.84', '2151298.40', '2151298.40', '1660826.81', '100.0', '96.09', '[]', '0', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', '', 'Retrofitting of Academic Building (Y Building Audio Visual Room)', 'May 26, 2025', '', 'Official Development Assistance (ODA)', '', '4521138.56', '4994253.85', '4521138.56', '4521138.56', '4274894.72', '100.0', '100.0', '[]', '0', '0', 'Completed April 22, 2026', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', 'CMP-010-1352-24', 'Campus Modernization Project: Development Of Integrated Campus System', 'November 6, 2024
November 6, 2024', 'October 2, 2025
December 30, 2025', 'Official Development Assistance (ODA)', '', '1048533800.00', '1050000000.00', '1050000000.00', '1049972590.00', '938889392.41', '100.0', '90.06', '[]', '0', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', 'JRHS-014-2025', 'CONSTRUCTION OF JUNIOR HIGH SCHOOL', 'October 27, 2025', 'March 25, 2026', 'Local Fund', '', '4239809.64', '5000000.00', '5000000.00', '4987161.77', '4987161.77', '100.0', '100.0', '[]', '0', '0', 'Date Completed April 20, 2026', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q2', 'AB (OSA) - 013 - 2025', 'RETROFITTING OF ACADEMIC BUILDING (OLD OSA)', 'July 4, 2025', 'December 30, 2025', 'Official Development Assistance (ODA)', '', '15444058.57', '17599788.58', '15444058.57', '15444058.57', '10672138.39', '100.0', '69.1', '[]', '0', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', '', 'Retrofitting of Academic Building (Siguel)', 'June 9, 2025', 'October 30, 2025', 'Official Development Assistance (ODA)', '', '4506632.36', '4990641.05', '4505632.36', '4363289.78', '4089271.30', '100.0', '100.0', '[]', '0', '0', 'Completion Date September 2, 2026', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', '', 'Retrofitting of Academic Building (CSSH)', 'February 5, 2025', 'August 31, 2025', 'Official Development Assistance (ODA)', '', '2151298.40', '2395331.84', '2151298.40', '2151298.40', '1660826.81', '100.0', '100.0', '[]', '0', '0', 'Completion Date July 3, 2026', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', 'CMP-010-1352-24', 'Campus Modernization Project: Development Of Integrated Campus System', 'November 6, 2024
November 6, 2024', 'October 2, 2025
December 30, 2025', 'Official Development Assistance (ODA)', '', '1048533800.00', '1050000000.00', '1050000000.00', '1049972590.00', '938889392.42', '100.0', '98.0', '[]', '0', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', 'AB (OSA) - 013 - 2025', 'RETROFITTING OF ACADEMIC BUILDING (OLD OSA)', 'July 4, 2025', 'December 30, 2025', 'Official Development Assistance (ODA)', '', '15444058.57', '17599788.58', '15444058.57', '15444058.57', '10672138.39', '100.0', '69.1', '[]', '0', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', 'IAB-006-2026', 'CONSTRUCTION OF INSTITUTE OF ISLAMIC ARABIC AND INTERNATIONAL STUDIES ACADEMIC BUILDING', 'August 3, 2026', 'December 30, 2026', 'Local Fund - IGF 2026', 'MSU-GSC', '5000000.00', '5000000.00', '5000000.00', '4983543.00', '703652.65', '28.9', '32.5', '[]', '17', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', 'JRHS2-005-2026', 'CONSTRUCTION OF JUNIOR HIGH SCHOOL BUILDING 2', 'August 17, 2026', 'January 13, 2027', 'Local Fund - IGF 2026', 'MSU-GSC', '5000000.00', '5000000.00', '5000000.00', '4799995.57', '0.0', '36.0', '39.35', '[]', '12', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
INSERT INTO infrastructure_reports (period, code, title, start_dates, end_dates, fund_source, funding_agency, project_cost, appropriations, allotment, obligations, disbursements, target, actual, indicators, jobs_m, jobs_f, remarks, status, nro_remarks)
 SELECT '2026-Q3', 'ACB-001-114-2026', 'DESIGN AND BUILD OF FOUR STOREY MSU GSC ACADEMIC COMPLEX BUILDING', 'March 23, 2026', 'January 16, 2027', 'NGA General Appropriations Act', '', '150000000.00', '150000000.00', '150000000.00', '136360000.00', '20454000.00', '6.8', '11.3', '[]', '20', '0', '', 'Endorsed', '' FROM DUAL WHERE @load_infrastructure = 1;
COMMIT;
