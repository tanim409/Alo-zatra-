-- ShikkhaSetu Synthetic Demo Seed Data
-- Run once against Supabase PostgreSQL. All data is synthetic for hackathon demonstration.

-- 1. Lookup: Districts (All 64 districts of Bangladesh)
INSERT INTO districts (code, name_en, name_bn) VALUES
  -- Dhaka Division (13)
  ('dhaka', 'Dhaka', 'ঢাকা'),
  ('faridpur', 'Faridpur', 'ফরিদপুর'),
  ('gazipur', 'Gazipur', 'গাজীপুর'),
  ('gopalganj', 'Gopalganj', 'গোপালগঞ্জ'),
  ('kishoreganj', 'Kishoreganj', 'কিশোরগঞ্জ'),
  ('madaripur', 'Madaripur', 'মাদারীপুর'),
  ('manikganj', 'Manikganj', 'মানিকগঞ্জ'),
  ('munshiganj', 'Munshiganj', 'মুন্সীগঞ্জ'),
  ('narayanganj', 'Narayanganj', 'নারায়ণগঞ্জ'),
  ('narsingdi', 'Narsingdi', 'নরসিংদী'),
  ('rajbari', 'Rajbari', 'রাজবাড়ী'),
  ('shariatpur', 'Shariatpur', 'শরীয়তপুর'),
  ('tangail', 'Tangail', 'টাঙ্গাইল'),
  -- Chattogram Division (11)
  ('bandarban', 'Bandarban', 'বান্দরবান'),
  ('brahmanbaria', 'Brahmanbaria', 'ব্রাহ্মণবাড়িয়া'),
  ('chandpur', 'Chandpur', 'চাঁদপুর'),
  ('chattogram', 'Chattogram', 'চট্টগ্রাম'),
  ('coxsbazar', 'Cox''s Bazar', 'কক্সবাজার'),
  ('cumilla', 'Cumilla', 'কুমিল্লা'),
  ('feni', 'Feni', 'ফেনী'),
  ('khagrachhari', 'Khagrachhari', 'খাগড়াছড়ি'),
  ('lakshmipur', 'Lakshmipur', 'লক্ষ্মীপুর'),
  ('noakhali', 'Noakhali', 'নোয়াখালী'),
  ('rangamati', 'Rangamati', 'রাঙামাটি'),
  -- Rajshahi Division (8)
  ('bogura', 'Bogura', 'বগুড়া'),
  ('chapainawabganj', 'Chapainawabganj', 'চাঁপাইনবাবগঞ্জ'),
  ('joypurhat', 'Joypurhat', 'জয়পুরহাট'),
  ('naogaon', 'Naogaon', 'নওগাঁ'),
  ('natore', 'Natore', 'নাটোর'),
  ('pabna', 'Pabna', 'পাবনা'),
  ('rajshahi', 'Rajshahi', 'রাজশাহী'),
  ('sirajganj', 'Sirajganj', 'সিরাজগঞ্জ'),
  -- Khulna Division (10)
  ('bagerhat', 'Bagerhat', 'বাগেরহাট'),
  ('chuadanga', 'Chuadanga', 'চুয়াডাঙ্গা'),
  ('jashore', 'Jashore', 'যশোর'),
  ('jhenaidah', 'Jhenaidah', 'ঝিনাইদহ'),
  ('khulna', 'Khulna', 'খুলনা'),
  ('kushtia', 'Kushtia', 'কুষ্টিয়া'),
  ('magura', 'Magura', 'মাগুরা'),
  ('meherpur', 'Meherpur', 'মেহেরপুর'),
  ('narail', 'Narail', 'নড়াইল'),
  ('satkhira', 'Satkhira', 'সাতক্ষীরা'),
  -- Barishal Division (6)
  ('barguna', 'Barguna', 'বরগুনা'),
  ('barishal', 'Barishal', 'বরিশাল'),
  ('bhola', 'Bhola', 'ভোলা'),
  ('jhalokathi', 'Jhalokathi', 'ঝালকাঠি'),
  ('patuakhali', 'Patuakhali', 'পটুয়াখালী'),
  ('pirojpur', 'Pirojpur', 'পিরোজপুর'),
  -- Sylhet Division (4)
  ('habiganj', 'Habiganj', 'হবিগঞ্জ'),
  ('moulvibazar', 'Moulvibazar', 'মৌলভীবাজার'),
  ('sunamganj', 'Sunamganj', 'সুনামগঞ্জ'),
  ('sylhet', 'Sylhet', 'সিলেট'),
  -- Rangpur Division (8)
  ('dinajpur', 'Dinajpur', 'দিনাজপুর'),
  ('gaibandha', 'Gaibandha', 'গাইবান্ধা'),
  ('kurigram', 'Kurigram', 'কুড়িগ্রাম'),
  ('lalmonirhat', 'Lalmonirhat', 'লালমনিরহাট'),
  ('nilphamari', 'Nilphamari', 'নীলফামারী'),
  ('panchagarh', 'Panchagarh', 'পঞ্চগড়'),
  ('rangpur', 'Rangpur', 'রংপুর'),
  ('thakurgaon', 'Thakurgaon', 'ঠাকুরগাঁও'),
  -- Mymensingh Division (4)
  ('jamalpur', 'Jamalpur', 'জামালপুর'),
  ('mymensingh', 'Mymensingh', 'ময়মনসিংহ'),
  ('netrokona', 'Netrokona', 'নেত্রকোণা'),
  ('sherpur', 'Sherpur', 'শেরপুর')
ON CONFLICT (code) DO NOTHING;

-- 2. Lookup: Barriers
INSERT INTO barriers (code, label_en, label_bn, default_task_en, default_task_bn) VALUES
  ('school_far', 'School too far', 'স্কুল অনেক দূরে', 'Arrange safe transport or nearby school transfer', 'নিরাপদ যাতায়াত বা নিকটস্থ স্কুলে ভর্তির ব্যবস্থা করা'),
  ('no_certificate', 'No birth certificate', 'জন্ম নিবন্ধন সনদ নেই', 'Assist family with Union/City birth registration', 'ইউনিয়ন/সিটি কর্পোরেশনে জন্ম নিবন্ধনে সহায়তা করা'),
  ('family_unwilling', 'Family hesitant', 'পরিবার অনাগ্রহী', 'Conduct guardian counseling and home visit', 'অভিভাবকদের সাথে পরামর্শ ও হোম ভিজিট করা'),
  ('child_working', 'Child working for income', 'শিশু কাজের সাথে যুক্ত', 'Arrange monthly food support to offset lost income', 'আয় ঘাটতি পূরণে মাসিক খাদ্য সহায়তার ব্যবস্থা করা'),
  ('cost', 'Cannot afford books/fees', 'বই ও খরচের সামর্থ্য নেই', 'Fulfill books, uniform, and fee needs via pledges', 'বই, ইউনিফর্ম ও ফি অনুদানের মাধ্যমে পূরণ করা'),
  ('other', 'Other barrier', 'অন্যান্য বাধা', 'Assess individual barrier and assign local mentor', 'ব্যক্তিগত সমস্যা যাচাই করে স্থানীয় মেন্টর নিয়োগ করা')
ON CONFLICT (code) DO NOTHING;

-- 3. Lookup: Need Types (with default amounts & frequencies)
INSERT INTO need_types (code, label_en, label_bn, default_amount, default_frequency) VALUES
  ('books', 'Books & Stationery', 'বই ও খাতা-কলম', 1500.00, 'one_time'),
  ('uniform', 'School Uniform & Shoes', 'স্কুল ইউনিফর্ম ও জুতা', 2000.00, 'one_time'),
  ('exam_fee', 'Exam Fee', 'পরীক্ষার ফি', 600.00, 'one_time'),
  ('tuition', 'Tuition / Transport', 'টিউশন / যাতায়াত', 1200.00, 'monthly'),
  ('food_support', 'Monthly Food Support', 'মাসিক খাদ্য সহায়তা', 2500.00, 'monthly'),
  ('other', 'Other Support', 'অন্যান্য সহায়তা', 1000.00, 'one_time')
ON CONFLICT (code) DO UPDATE SET
  default_amount = EXCLUDED.default_amount,
  default_frequency = EXCLUDED.default_frequency;

-- 4. Demo Users (is_demo = true, one per role: family, supporter, admin; password: DemoPassword123!)
INSERT INTO users (id, email, password_hash, full_name, role, status, organization_name, phone, district, verification_note, is_demo, created_at, updated_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'family.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'Rahima Begum', 'family', 'verified', NULL, '+8801000000001', 'dhaka', 'Verified family/helper account', true, NOW(), NOW()),
  ('11111111-1111-1111-1111-111111111112', 'family2.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'Karim Mia', 'family', 'verified', NULL, '+8801000000011', 'dhaka', 'Verified family/helper account', false, NOW(), NOW()),
  ('11111111-1111-1111-1111-111111111113', 'family3.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'Nargis Begum', 'family', 'verified', NULL, '+8801000000012', 'gazipur', 'Verified family/helper account', false, NOW(), NOW()),
  ('11111111-1111-1111-1111-111111111114', 'family4.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'Rezaul Karim', 'family', 'verified', NULL, '+8801000000013', 'chattogram', 'Verified family/helper account', false, NOW(), NOW()),
  ('11111111-1111-1111-1111-111111111115', 'family5.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'Mizanur Rahman', 'family', 'verified', NULL, '+8801000000014', 'sylhet', 'Verified family/helper account', false, NOW(), NOW()),
  ('22222222-2222-2222-2222-222222222222', 'supporter.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'Alo Foundation', 'supporter', 'verified', 'Alo Education Trust', '+8801000000002', 'dhaka', 'Verified account', true, NOW(), NOW()),
  ('44444444-4444-4444-4444-444444444444', 'admin.demo@shikkhasetu.org', '$2b$12$7Uwxv.r3fnm3AX4QJF3O8u8NQq8PH0kBgLnCw./ayeg3d2LXCBgJG', 'ShikkhaSetu Admin', 'admin', 'verified', 'ShikkhaSetu Core', '+8801000000004', 'dhaka', 'System administrator', true, NOW(), NOW())
ON CONFLICT (email) DO NOTHING;

-- 5. Synthetic Demo Cases (covering every status)
INSERT INTO cases (
  id, case_code, submitted_by_id, status, status_note,
  child_name, age, gender, district, upazila, address, guardian_name, guardian_phone, photo_path,
  in_school, school_name, target_class, story, primary_barrier, barriers,
  has_birth_certificate, birth_reg_hmac, birth_reg_last4, temp_id, possible_duplicate_of_id,
  responsible_supporter_id, responsibility_status, linked_school_id, admission_confirmed, fee_receipt_confirmed,
  verified_by_id, verified_at, created_at, updated_at
) VALUES
  -- Case 1: verified (waiting for supporter, > 7 days old for F14 unclaimed alert)
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'SS-2026-0001', '11111111-1111-1111-1111-111111111111', 'verified', 'Verified by local school representative',
    'Tanvir Hasan', 9, 'boy', 'dhaka', 'Mirpur', 'Block C, Mirpur-11, Dhaka', 'Karim Mia', '+8801000000101', NULL,
    false, NULL, 'Class 3', 'child stopped attending after family moved for work.', 'cost', '["cost", "school_far"]'::jsonb,
    true, 'demo_hmac_0001_synthetic_only', '4321', NULL, NULL,
    NULL, 'none', NULL, false, false,
    NULL, NOW() - INTERVAL '9 days', NOW() - INTERVAL '10 days', NOW() - INTERVAL '9 days'
  ),
  -- Case 2: verified + child_working + temp_id (no certificate)
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'SS-2026-0002', '11111111-1111-1111-1111-111111111112', 'verified', 'Verified via community outreach',
    'Mina Akter', 11, 'girl', 'dhaka', 'Kamrangirchar', 'Ward 56, Kamrangirchar, Dhaka', 'Salma Khatun', '+8801000000102', NULL,
    false, NULL, 'Class 5', 'child helps in family tea stall; needs food support to return to school.', 'child_working', '["child_working", "no_certificate"]'::jsonb,
    false, NULL, NULL, 'TMP-2026-0002', NULL,
    NULL, 'none', NULL, false, false,
    '44444444-4444-4444-4444-444444444444', NOW() - INTERVAL '3 days', NOW() - INTERVAL '4 days', NOW() - INTERVAL '3 days'
  ),
  -- Case 3: accepted (responsible supporter approved, awaiting admission)
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'SS-2026-0003', '11111111-1111-1111-1111-111111111112', 'accepted', 'Responsibility approved for Alo Education Trust',
    'Rafiul Islam', 8, 'boy', 'dhaka', 'Mirpur', 'Section 6, Mirpur, Dhaka', 'Jamal Uddin', '+8801000000103', NULL,
    false, 'Mirpur Model Govt. Primary School', 'Class 2', 'supporter assigned, school admission in progress.', 'cost', '["cost"]'::jsonb,
    true, 'demo_hmac_0003_synthetic_only', '8765', NULL, NULL,
    '22222222-2222-2222-2222-222222222222', 'approved', NULL, false, false,
    NULL, NOW() - INTERVAL '6 days', NOW() - INTERVAL '7 days', NOW() - INTERVAL '2 days'
  ),
  -- Case 4: admitted (with low attendance < 75% for F9/F11 demo!)
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'SS-2026-0004', '11111111-1111-1111-1111-111111111113', 'admitted', 'Admitted to Mirpur Model Govt. Primary School',
    'Sumaiya Khatun', 10, 'girl', 'dhaka', 'Mirpur', 'Section 2, Mirpur, Dhaka', 'Nargis Begum', '+8801000000104', NULL,
    true, 'Mirpur Model Govt. Primary School', 'Class 4', 'child admitted and receiving monthly food support.', 'child_working', '["child_working", "cost"]'::jsonb,
    true, 'demo_hmac_0004_synthetic_only', '2468', NULL, NULL,
    '22222222-2222-2222-2222-222222222222', 'approved', NULL, true, false,
    NULL, NOW() - INTERVAL '45 days', NOW() - INTERVAL '50 days', NOW() - INTERVAL '1 day'
  ),
  -- Case 5: fees_paid
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5', 'SS-2026-0005', '11111111-1111-1111-1111-111111111113', 'fees_paid', 'Admission and term fees confirmed by school',
    'Nabil Ahmed', 7, 'boy', 'gazipur', 'Tongi', 'Station Road, Tongi, Gazipur', 'Farida Yasmin', '+8801000000105', NULL,
    true, 'Mirpur Model Govt. Primary School', 'Class 1', 'enrolled and fees paid.', 'school_far', '["school_far"]'::jsonb,
    true, 'demo_hmac_0005_synthetic_only', '1357', NULL, NULL,
    '22222222-2222-2222-2222-222222222222', 'approved', NULL, true, true,
    '44444444-4444-4444-4444-444444444444', NOW() - INTERVAL '30 days', NOW() - INTERVAL '35 days', NOW() - INTERVAL '5 days'
  ),
  -- Case 6: completed
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa6', 'SS-2026-0006', '11111111-1111-1111-1111-111111111114', 'completed', 'Annual school transition completed successfully',
    'Farhana Yasmin', 12, 'girl', 'chattogram', 'Kotwali', 'Anderkilla, Chattogram', 'Rezaul Karim', '+8801000000106', NULL,
    true, 'Chattogram Ideal Primary School', 'Class 6', 'completed primary transition.', 'family_unwilling', '["family_unwilling"]'::jsonb,
    true, 'demo_hmac_0006_synthetic_only', '9876', NULL, NULL,
    '22222222-2222-2222-2222-222222222222', 'approved', NULL, true, true,
    '44444444-4444-4444-4444-444444444444', NOW() - INTERVAL '90 days', NOW() - INTERVAL '95 days', NOW() - INTERVAL '10 days'
  ),
  -- Case 7: submitted (awaiting verification)
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa7', 'SS-2026-0007', '11111111-1111-1111-1111-111111111111', 'submitted', NULL,
    'Sajib Roy', 9, 'boy', 'rajshahi', 'Boalia', 'Shaheb Bazar, Rajshahi', 'Bimal Roy', '+8801000000107', NULL,
    false, NULL, 'Class 3', 'newly submitted, waiting for verification.', 'cost', '["cost"]'::jsonb,
    false, NULL, NULL, 'TMP-2026-0007', NULL,
    NULL, 'none', NULL, false, false,
    NULL, NULL, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'
  ),
  -- Case 8: rejected
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa8', 'SS-2026-0008', '11111111-1111-1111-1111-111111111114', 'rejected', 'Incomplete guardian verification during phone check',
    'Imran Hossain', 10, 'boy', 'khulna', 'Sonadanga', 'Sonadanga R/A, Khulna', 'Anwar Hossain', '+8801000000108', NULL,
    false, NULL, 'Class 4', 'rejected during verification.', 'other', '["other"]'::jsonb,
    false, NULL, NULL, 'TMP-2026-0008', NULL,
    NULL, 'none', NULL, false, false,
    '44444444-4444-4444-4444-444444444444', NOW() - INTERVAL '12 days', NOW() - INTERVAL '14 days', NOW() - INTERVAL '12 days'
  ),
  -- Case 9: withdrawn
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa9', 'SS-2026-0009', '11111111-1111-1111-1111-111111111115', 'withdrawn', 'Family withdrew application after relocating',
    'Nusrat Jahan', 8, 'girl', 'sylhet', 'Kotwali', 'Zindabazar, Sylhet', 'Mizanur Rahman', '+8801000000109', NULL,
    false, NULL, 'Class 2', 'withdrawn by family.', 'school_far', '["school_far"]'::jsonb,
    false, NULL, NULL, 'TMP-2026-0009', NULL,
    NULL, 'none', NULL, false, false,
    NULL, NULL, NOW() - INTERVAL '20 days', NOW() - INTERVAL '18 days'
  )
ON CONFLICT (case_code) DO NOTHING;

-- 6. Case Needs (matching story and estimated monthly cost; food_support included for working children)
INSERT INTO case_needs (id, case_id, need_type, description, frequency, amount_required, amount_pledged, created_at) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'books', 'Class 3 textbooks and notebooks', 'one_time', 1500.00, 500.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'uniform', 'Two sets of school uniform and shoes', 'one_time', 2200.00, 0.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb6', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'tuition', 'Monthly transport and after-school tutoring', 'monthly', 1200.00, 0.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'books', 'Class 5 books and geometry box', 'one_time', 1800.00, 600.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb7', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'food_support', 'Monthly family food package to offset tea-stall earnings', 'monthly', 2500.00, 0.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'tuition', 'Admission & registration materials', 'one_time', 2500.00, 2500.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb8', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'books', 'Class 2 stationery and bag', 'one_time', 1200.00, 0.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'exam_fee', 'Half-yearly exam fee', 'one_time', 600.00, 600.00, NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb9', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'food_support', 'Monthly rice, lentils & oil to replace lost income', 'monthly', 2500.00, 2500.00, NOW())
ON CONFLICT (id) DO NOTHING;

-- 7. Status Events
INSERT INTO case_status_events (id, case_id, from_status, to_status, actor_id, actor_role, note, created_at) VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', NULL, 'submitted', '11111111-1111-1111-1111-111111111111', 'family', 'Case submitted', NOW() - INTERVAL '10 days'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'submitted', 'verified', '44444444-4444-4444-4444-444444444444', 'admin', 'Verified by local school representative', NOW() - INTERVAL '9 days'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, 'submitted', '11111111-1111-1111-1111-111111111111', 'family', 'Case submitted', NOW() - INTERVAL '50 days'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'submitted', 'verified', '44444444-4444-4444-4444-444444444444', 'admin', 'Verified', NOW() - INTERVAL '45 days'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc5', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'verified', 'accepted', '44444444-4444-4444-4444-444444444444', 'admin', 'Supporter responsibility approved', NOW() - INTERVAL '40 days'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc6', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'accepted', 'admitted', '44444444-4444-4444-4444-444444444444', 'admin', 'Admitted to Class 4', NOW() - INTERVAL '35 days')
ON CONFLICT (id) DO NOTHING;

-- 8. Barrier Action Tasks
INSERT INTO action_tasks (id, case_id, barrier_code, title, assignee_id, status, note, created_at, updated_at) VALUES
  ('dddddddd-dddd-dddd-dddd-ddddddddddd1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'cost', 'Fulfill books, uniform, and fee needs via pledges', NULL, 'in_progress', 'Partial book pledge received', NOW(), NOW()),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'school_far', 'Arrange safe transport or nearby school transfer', NULL, 'pending', NULL, NOW(), NOW()),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'child_working', 'Arrange monthly food support to offset lost income', '22222222-2222-2222-2222-222222222222', 'completed', 'Monthly rice and lentils pledge active', NOW(), NOW()),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'child_working', 'Low attendance follow-up (<75% in 2026-03)', '22222222-2222-2222-2222-222222222222', 'pending', 'Attendance dropped to 60.0%; check family support', NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 9. Food Pledge & Deliveries for Case 4 (child_working)
INSERT INTO food_pledges (id, case_id, supporter_id, items_description, months_count, status, created_at) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', '22222222-2222-2222-2222-222222222222', '20kg rice, 3kg lentils, 2L cooking oil per month', 3, 'active', NOW() - INTERVAL '35 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO food_deliveries (id, pledge_id, month_number, month_label, status, delivered_at, note) VALUES
  ('ffffffff-ffff-ffff-ffff-fffffffffff1', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 1, '2026-02', 'delivered', NOW() - INTERVAL '25 days', 'Delivered to guardian'),
  ('ffffffff-ffff-ffff-ffff-fffffffffff2', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 2, '2026-03', 'delivered', NOW() - INTERVAL '5 days', 'Delivered to guardian'),
  ('ffffffff-ffff-ffff-ffff-fffffffffff3', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 3, '2026-04', 'pending', NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 10. Attendance Records for Case 4 (3 months, approved, including one low-attendance < 75% month!)
INSERT INTO attendance_records (id, case_id, school_id, submitted_by_id, month, days_open, days_present, percentage, alert_triggered, status, created_at) VALUES
  ('12121212-1212-1212-1212-121212121210', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, '22222222-2222-2222-2222-222222222222', '2026-01', 23, 21, 91.30, false, 'approved', NOW() - INTERVAL '45 days'),
  ('12121212-1212-1212-1212-121212121211', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, '22222222-2222-2222-2222-222222222222', '2026-02', 22, 19, 86.36, false, 'approved', NOW() - INTERVAL '20 days'),
  ('12121212-1212-1212-1212-121212121212', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', NULL, '22222222-2222-2222-2222-222222222222', '2026-03', 20, 12, 60.00, true, 'approved', NOW() - INTERVAL '1 day')
ON CONFLICT (case_id, month) DO NOTHING;

-- 11. Sample Child Report (F13)
INSERT INTO child_reports (id, reporter_id, district, area, description, status, created_at) VALUES
  ('13131313-1313-1313-1313-131313131311', '11111111-1111-1111-1111-111111111111', 'dhaka', 'Near Mirpur-10 Bus Stand', 'child around age 9 seen selling water bottles during school hours.', 'open', NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

-- 12. Sample Notification
INSERT INTO notifications (id, user_id, case_id, title, message, is_read, created_at) VALUES
  ('14141414-1414-1414-1414-141414141411', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'Low Attendance Alert: SS-2026-0004', 'Attendance for 2026-03 was 60.00% (below 75%). Follow-up task created; food support remains active.', false, NOW() - INTERVAL '1 day'),
  ('14141414-1414-1414-1414-141414141412', '44444444-4444-4444-4444-444444444444', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'Low Attendance Alert: SS-2026-0004', 'Attendance for 2026-03 was 60.00% (below 75%).', false, NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

-- 13. Extended "About this child" fields for seeded cases
UPDATE cases SET
  current_situation = CASE
    WHEN case_code = 'SS-2026-0001' THEN 'Out of school for 4 months after family relocation'
    WHEN case_code = 'SS-2026-0002' THEN 'Working part-time at a local tea stall'
    WHEN case_code = 'SS-2026-0003' THEN 'Preparing for Class 2 admission'
    WHEN case_code = 'SS-2026-0004' THEN 'Enrolled in Class 4, attending with food support'
    ELSE 'Out of school and awaiting support'
  END,
  daily_work_type = CASE WHEN primary_barrier = 'child_working' THEN 'Tea stall & light errands' ELSE 'None' END,
  daily_work_hours = CASE WHEN primary_barrier = 'child_working' THEN 5 ELSE 0 END,
  workplace_name = CASE WHEN primary_barrier = 'child_working' THEN 'Kamrangirchar Corner Tea Stall' ELSE NULL END,
  family_situation = 'Low-income single-earner household',
  reason_not_attending = CASE
    WHEN primary_barrier = 'child_working' THEN 'Family relies on child earnings for daily food'
    ELSE 'Unable to afford books, uniform, and transport'
  END,
  estimated_monthly_cost = CASE WHEN primary_barrier = 'child_working' THEN 2500.00 ELSE 1200.00 END
WHERE current_situation IS NULL;
