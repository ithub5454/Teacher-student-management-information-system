const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const { engine } = require('express-handlebars');

const app = express();
const PORT = process.env.PORT || 3000;

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir);
}

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage });

// Express configuration
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// Session configuration
app.use(session({
    secret: 'tsmis-secret-key-2023',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// Handlebars configuration
const hbs = engine({
    extname: '.hbs',
    defaultLayout: 'main',
    layoutsDir: path.join(__dirname, 'views/layouts'),
    partialsDir: path.join(__dirname, 'views/partials'),
    helpers: {
        eq: (a, b) => a === b,
        formatDate: (date) => {
            if (!date) return '';
            return new Date(date).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });
        },
        math: (a, operator, b) => {
            const numA = parseInt(a) || 0;
            const numB = parseInt(b) || 0;
            switch(operator) {
                case '*': return numA * numB;
                case '+': return numA + numB;
                case '-': return numA - numB;
                case '/': return numA / numB;
                default: return 0;
            }
        },
        split: (str, separator) => {
            if (!str) return [];
            return str.split(separator).filter(item => item.trim());
        },
        now: () => new Date().toISOString()
    }
});

app.engine('hbs', hbs);
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

// Database initialization
const db = new sqlite3.Database('./tsmis.db');

// Initialize database tables
db.serialize(() => {
    // Admin table
    db.run(`CREATE TABLE IF NOT EXISTS admins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL
    )`);

    // Levels table
    db.run(`CREATE TABLE IF NOT EXISTS levels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level_name TEXT UNIQUE NOT NULL
    )`);

    // Subjects table
    db.run(`CREATE TABLE IF NOT EXISTS subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level_id INTEGER,
        subject_name TEXT NOT NULL,
        FOREIGN KEY (level_id) REFERENCES levels(id)
    )`);

    // Units/Chapters table
    db.run(`CREATE TABLE IF NOT EXISTS units (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_id INTEGER,
        unit_name TEXT NOT NULL,
        unit_number INTEGER NOT NULL,
        description TEXT,
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    )`);

    // Teachers table (updated to allow multiple subjects)
    db.run(`CREATE TABLE IF NOT EXISTS teachers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        gender TEXT NOT NULL,
        phone TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        approved INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Teacher Subjects junction table for many-to-many relationship
    db.run(`CREATE TABLE IF NOT EXISTS teacher_subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher_id INTEGER,
        subject_id INTEGER,
        level_id INTEGER,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id),
        FOREIGN KEY (level_id) REFERENCES levels(id),
        UNIQUE(teacher_id, subject_id, level_id)
    )`);

    // Students table
    db.run(`CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        gender TEXT NOT NULL,
        level_id INTEGER,
        teacher_id INTEGER,
        phone TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        approved INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (level_id) REFERENCES levels(id),
        FOREIGN KEY (teacher_id) REFERENCES teachers(id)
    )`);

    // Quizzes table
    db.run(`CREATE TABLE IF NOT EXISTS quizzes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher_id INTEGER,
        level_id INTEGER,
        subject_id INTEGER,
        quiz_name TEXT NOT NULL,
        total_marks INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id),
        FOREIGN KEY (level_id) REFERENCES levels(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    )`);

    // Questions table (enhanced with multiple question types)
    db.run(`CREATE TABLE IF NOT EXISTS questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        quiz_id INTEGER,
        question_text TEXT NOT NULL,
        question_type TEXT NOT NULL DEFAULT 'multiple_choice',
        correct_answer TEXT NOT NULL,
        options TEXT, -- JSON array of options for multiple choice, matching, etc.
        marks INTEGER NOT NULL,
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id)
    )`);

    // Assignments table
    db.run(`CREATE TABLE IF NOT EXISTS assignments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher_id INTEGER,
        level_id INTEGER,
        subject_id INTEGER,
        title TEXT NOT NULL,
        description TEXT,
        file_path TEXT,
        total_marks INTEGER,
        deadline DATE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id),
        FOREIGN KEY (level_id) REFERENCES levels(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    )`);

    // Materials table
    db.run(`CREATE TABLE IF NOT EXISTS materials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher_id INTEGER,
        level_id INTEGER,
        subject_id INTEGER,
        title TEXT NOT NULL,
        content TEXT,
        file_path TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id),
        FOREIGN KEY (level_id) REFERENCES levels(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    )`);

    // Quiz attempts table
    db.run(`CREATE TABLE IF NOT EXISTS quiz_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        quiz_id INTEGER,
        student_id INTEGER,
        score INTEGER,
        total_marks INTEGER,
        answers TEXT,
        completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (quiz_id) REFERENCES quizzes(id),
        FOREIGN KEY (student_id) REFERENCES students(id)
    )`);

    // Insert default admin if not exists
    const adminPassword = bcrypt.hashSync('Admin@216085454', 10);
    db.run(`INSERT OR IGNORE INTO admins (username, password) VALUES (?, ?)`,
        ['felicienga10@gmail.com', adminPassword]);

    // Insert default levels if not exists
    const defaultLevels = ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
    defaultLevels.forEach(level => {
        db.run(`INSERT OR IGNORE INTO levels (level_name) VALUES (?)`, [level]);
    });
});

// Middleware to make user data available to all templates
app.use((req, res, next) => {
    res.locals.user = req.session.user;
    res.locals.userType = req.session.userType;
    next();
});

// Routes
app.use('/admin', require('./routes/admin'));
app.use('/teacher', require('./routes/teacher'));
app.use('/student', require('./routes/student'));
app.use('/', require('./routes/index'));

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).render('error', { 
        message: 'Something went wrong!',
        error: process.env.NODE_ENV === 'development' ? err : {}
    });
});

app.listen(PORT, () => {
    console.log(`TSMIS Server running on http://localhost:${PORT}`);
});