const express = require('express');
const router = express.Router();
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const { preventAuth } = require('../middleware/auth');

// Database connection
const db = new sqlite3.Database('./tsmis.db');

// Home page
router.get('/', (req, res) => {
    // Redirect authenticated users to their respective dashboards
    if (req.session.userType === 'admin') {
        return res.redirect('/admin/dashboard');
    }
    if (req.session.userType === 'teacher') {
        return res.redirect('/teacher/dashboard');
    }
    if (req.session.userType === 'student') {
        return res.redirect('/student/dashboard');
    }

    // Get some statistics for homepage
    db.get('SELECT COUNT(*) as count FROM teachers', (err, teacherCount) => {
        if (err) console.error(err);
        
        db.get('SELECT COUNT(*) as count FROM students', (err, studentCount) => {
            if (err) console.error(err);
            
            db.get('SELECT COUNT(*) as count FROM subjects', (err, subjectCount) => {
                if (err) console.error(err);
                
                db.get('SELECT COUNT(*) as count FROM levels', (err, levelCount) => {
                    if (err) console.error(err);
                    
                    res.render('home', {
                        stats: {
                            teachers: teacherCount ? teacherCount.count : 0,
                            students: studentCount ? studentCount.count : 0,
                            subjects: subjectCount ? subjectCount.count : 0,
                            levels: levelCount ? levelCount.count : 0
                        }
                    });
                });
            });
        });
    });
});

// Registration page
router.get('/register', preventAuth, (req, res) => {
    res.render('register');
});

// Teacher registration (updated for subject-level combinations)
router.post('/register/teacher', preventAuth, (req, res) => {
    const { name, gender, phone, subjectLevels, password } = req.body;

    if (!name || !gender || !phone || !password) {
        return res.render('register', { error: 'All fields are required' });
    }

    if (!subjectLevels) {
        return res.render('register', { error: 'Please select at least one subject-level combination' });
    }

    // Convert to arrays if single values
    const subjectLevelArray = Array.isArray(subjectLevels) ? subjectLevels : [subjectLevels];

    if (subjectLevelArray.length === 0) {
        return res.render('register', { error: 'Please select at least one subject-level combination' });
    }

    // Parse subject-level combinations (format: "subjectId-levelId")
    const combinations = [];
    for (let combination of subjectLevelArray) {
        const [subjectId, levelId] = combination.split('-');
        if (subjectId && levelId) {
            combinations.push({ subjectId: parseInt(subjectId), levelId: parseInt(levelId) });
        }
    }

    if (combinations.length === 0) {
        return res.render('register', { error: 'Invalid subject-level combinations selected' });
    }

    // Check if teacher already exists
    db.get('SELECT * FROM teachers WHERE phone = ?', [phone], (err, teacher) => {
        if (err) {
            return res.render('register', { error: 'Database error' });
        }

        if (teacher) {
            return res.render('register', { error: 'Teacher with this phone already exists' });
        }

        const hashedPassword = bcrypt.hashSync(password, 10);

        // Create teacher account first
        db.run(
            'INSERT INTO teachers (name, gender, phone, password) VALUES (?, ?, ?, ?)',
            [name, gender, phone, hashedPassword],
            function(err) {
                if (err) {
                    return res.render('register', { error: 'Error creating teacher account' });
                }

                const teacherId = this.lastID;

                // Insert teacher-subject-level combinations
                let inserted = 0;
                let hasError = false;

                combinations.forEach(({ subjectId, levelId }) => {
                    db.run(
                        'INSERT INTO teacher_subjects (teacher_id, subject_id, level_id) VALUES (?, ?, ?)',
                        [teacherId, subjectId, levelId],
                        function(err) {
                            if (err && !hasError) {
                                hasError = true;
                                // Clean up teacher account if insertion fails
                                db.run('DELETE FROM teachers WHERE id = ?', [teacherId]);
                                return res.render('register', { error: 'Error creating teacher subjects' });
                            }

                            inserted++;
                            if (inserted === combinations.length && !hasError) {
                                res.render('register', { success: 'Teacher account created successfully! Please wait for admin approval.' });
                            }
                        }
                    );
                });
            }
        );
    });
});

// Student registration
router.post('/register/student', preventAuth, (req, res) => {
    const { name, gender, level, teacher, phone, password } = req.body;
    
    if (!name || !gender || !level || !teacher || !phone || !password) {
        return res.render('register', { error: 'All fields are required' });
    }
    
    // Check if student already exists
    db.get('SELECT * FROM students WHERE phone = ?', [phone], (err, student) => {
        if (err) {
            return res.render('register', { error: 'Database error' });
        }
        
        if (student) {
            return res.render('register', { error: 'Student with this phone already exists' });
        }
        
        const hashedPassword = bcrypt.hashSync(password, 10);
        
        db.run(
            'INSERT INTO students (name, gender, level_id, teacher_id, phone, password) VALUES (?, ?, ?, ?, ?, ?)',
            [name, gender, level, teacher, phone, hashedPassword],
            function(err) {
                if (err) {
                    return res.render('register', { error: 'Error creating student account' });
                }
                
                res.render('register', { success: 'Student account created successfully! Please wait for teacher approval.' });
            }
        );
    });
});

// Login page
router.get('/login', preventAuth, (req, res) => {
    res.render('login');
});

// Teacher login
router.post('/login/teacher', preventAuth, (req, res) => {
    const { phone, password } = req.body;
    
    if (!phone || !password) {
        return res.render('login', { error: 'Phone and password are required' });
    }
    
    db.get('SELECT * FROM teachers WHERE phone = ?', [phone], (err, teacher) => {
        if (err) {
            return res.render('login', { error: 'Database error' });
        }
        
        if (!teacher) {
            return res.render('login', { error: 'Invalid phone or password' });
        }
        
        if (!teacher.approved) {
            return res.render('login', { error: 'Your account is not approved yet. Please contact administrator.' });
        }
        
        const validPassword = bcrypt.compareSync(password, teacher.password);
        
        if (!validPassword) {
            return res.render('login', { error: 'Invalid phone or password' });
        }
        
        req.session.user = teacher;
        req.session.userType = 'teacher';
        res.redirect('/teacher/dashboard');
    });
});

// Student login
router.post('/login/student', preventAuth, (req, res) => {
    const { phone, password, teacher_id } = req.body;
    
    if (!phone || !password || !teacher_id) {
        return res.render('login', { error: 'All fields are required' });
    }
    
    db.get('SELECT * FROM students WHERE phone = ? AND teacher_id = ?', [phone, teacher_id], (err, student) => {
        if (err) {
            return res.render('login', { error: 'Database error' });
        }
        
        if (!student) {
            return res.render('login', { error: 'Invalid credentials' });
        }
        
        if (!student.approved) {
            return res.render('login', { error: 'Your account is not approved yet. Please contact your teacher.' });
        }
        
        const validPassword = bcrypt.compareSync(password, student.password);
        
        if (!validPassword) {
            return res.render('login', { error: 'Invalid credentials' });
        }
        
        req.session.user = student;
        req.session.userType = 'student';
        res.redirect('/student/dashboard');
    });
});

// Logout
router.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// Get all approved teachers (AJAX)
router.get('/api/teachers/all', (req, res) => {
    db.all('SELECT * FROM teachers WHERE approved = 1 ORDER BY name', (err, teachers) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        
        res.json(teachers);
    });
});

// Get teachers for a specific level (AJAX)
router.get('/api/teachers/:levelId', (req, res) => {
    const levelId = req.params.levelId;
    
    db.all('SELECT * FROM teachers WHERE level_id = ? AND approved = 1', [levelId], (err, teachers) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        
        res.json(teachers);
    });
});

// Get subjects for dropdown (AJAX)
router.get('/api/subjects/:levelId', (req, res) => {
    const levelId = req.params.levelId;
    
    db.all('SELECT * FROM subjects WHERE level_id = ?', [levelId], (err, subjects) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        
        res.json(subjects);
    });
});

// Get all levels for dropdown (AJAX)
router.get('/api/levels', (req, res) => {
    db.all('SELECT * FROM levels ORDER BY level_name', (err, levels) => {
        if (err) {
            return res.status(500).json({ error: 'Database error' });
        }
        
        res.json(levels);
    });
});

module.exports = router;