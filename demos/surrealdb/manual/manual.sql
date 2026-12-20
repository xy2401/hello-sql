UPSERT student:chen SET name = '小陈';
UPSERT student:grace SET name = 'Grace';
UPSERT course:sql SET title = 'SQL';
UPSERT enrollment:first SET student = student:chen, course = course:sql, status = 'active';
UPSERT enrollment:second SET student = student:grace, course = course:sql, status = 'completed';
SELECT student.name AS learner, course.title AS title, status FROM enrollment WHERE course = course:sql ORDER BY status;

UPSERT demo_course:one SET title = '入门';
UPSERT demo_signup:one SET course = demo_course:one, original_title = '入门';
UPDATE demo_course:one SET title = '基础入门';
SELECT course.title AS current_title, original_title FROM demo_signup:one;
