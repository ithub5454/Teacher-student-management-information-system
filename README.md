# Teacher Student Management Information System (TSMIS)

TSMIS is a comprehensive web-based platform that bridges the gap between teachers and students by providing digital tools for managing quizzes, assignments, study materials, and student progress tracking.

## Features

### 👨‍🏫 **Teacher Features**
- **User Registration**: Register with personal details, subject, and level
- **Quiz Management**: Create interactive quizzes with multiple choice questions
- **Assignment System**: Upload assignments with deadlines and track submissions
- **Study Materials**: Share notes, documents, and resources with students
- **Student Management**: Approve/reject student registrations and monitor their progress
- **Results Tracking**: View detailed quiz results and generate reports
- **Password Reset**: Secure password management system

### 👨‍🎓 **Student Features**
- **User Registration**: Register by selecting teacher and level
- **Secure Login**: Login with teacher selection, phone, and password
- **Material Access**: View and download study materials from teacher
- **Assignment Access**: View assignments and download resources
- **Quiz Taking**: Take online quizzes with automatic grading
- **Progress Tracking**: View quiz results and performance history
- **Password Reset**: Secure password management system

### 👨‍💼 **Admin Features**
- **Dashboard**: Overview of system statistics and activity
- **Level Management**: Create and manage educational levels (Grade 7, 8, etc.)
- **Subject Management**: Register subjects for each level
- **Teacher Management**: Approve/reject teachers and manage their accounts
- **Student Management**: Monitor and manage student accounts
- **System Control**: Full administrative control over the platform

## Technology Stack

- **Backend**: Node.js with Express.js
- **Database**: SQLite3
- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **UI Framework**: Bootstrap 5
- **Template Engine**: Handlebars.js
- **Authentication**: Express Sessions with bcryptjs
- **File Upload**: Multer middleware
- **Icons**: Font Awesome 6

## Installation

### Prerequisites
- Node.js (v14 or higher)
- npm (Node Package Manager)

### Setup Instructions

1. **Clone or download the project**
   ```bash
   # If you have the project files, navigate to the project directory
   cd teacher-student-management-system
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the server**
   ```bash
   npm start
   # or for development with auto-restart
   npm run dev
   ```

4. **Access the application**
   - Open your web browser and go to: `http://localhost:3000`
   - The database will be automatically created on first run

## Default Admin Account

The system comes with a pre-configured admin account:

- **Username**: `felicienga10@gmail.com`
- **Password**: `Admin@216085454`

**⚠️ Important**: Change the admin password after first login for security!

## Getting Started

### 1. Admin Setup
1. Login with the default admin credentials
2. Navigate to "Manage Levels" to add educational levels (e.g., Grade 7, Grade 8)
3. Add subjects for each level
4. Wait for teachers to register and approve them

### 2. Teacher Registration
1. Teachers register by selecting their level and subject
2. Wait for admin approval
3. Once approved, teachers can:
   - Add quizzes with questions
   - Upload assignments and materials
   - Approve student registrations
   - Monitor student progress

### 3. Student Registration
1. Students register by selecting their level and teacher
2. Wait for teacher approval
3. Once approved, students can:
   - Access study materials
   - View assignments
   - Take quizzes
   - Track their progress

## Project Structure

```
tsmis/
├── server.js                 # Main server file
├── package.json              # Project dependencies
├── tsmis.db                 # SQLite database (auto-created)
├── uploads/                 # File uploads directory
├── middleware/
│   └── auth.js             # Authentication middleware
├── routes/
│   ├── index.js           # Main routes (home, login, register)
│   ├── admin.js           # Admin routes
│   ├── teacher.js         # Teacher routes
│   └── student.js         # Student routes
├── views/
│   ├── layouts/
│   │   └── main.hbs       # Main layout template
│   ├── home.hbs           # Homepage
│   ├── register.hbs       # Registration page
│   ├── login.hbs          # Login page
│   ├── error.hbs          # Error page
│   ├── admin/             # Admin views
│   ├── teacher/           # Teacher views
│   └── student/           # Student views
└── public/
    ├── css/
    │   └── style.css      # Custom styles
    └── js/
        └── main.js        # Custom JavaScript
```

## Database Schema

### Core Tables
- **admins**: System administrators
- **levels**: Educational levels (Grade 7, 8, etc.)
- **subjects**: Subjects for each level
- **teachers**: Teacher accounts with approval status
- **students**: Student accounts linked to teachers
- **quizzes**: Quiz definitions created by teachers
- **questions**: Quiz questions and answers
- **assignments**: Assignment definitions with file uploads
- **materials**: Study materials and resources
- **quiz_attempts**: Student quiz submissions and scores

## API Endpoints

### Public Routes
- `GET /` - Homepage
- `GET /register` - Registration page
- `POST /register/teacher` - Teacher registration
- `POST /register/student` - Student registration
- `GET /login` - Login page
- `POST /login/teacher` - Teacher login
- `POST /login/student` - Student login
- `GET /api/levels` - Get all levels
- `GET /api/subjects/:levelId` - Get subjects for a level
- `GET /api/teachers/all` - Get all approved teachers
- `GET /api/teachers/:levelId` - Get teachers for a level

### Admin Routes
- `GET /admin/login` - Admin login page
- `POST /admin/login` - Admin login process
- `GET /admin/dashboard` - Admin dashboard
- `GET /admin/levels` - Manage levels
- `POST /admin/levels` - Add new level
- `POST /admin/levels/:id/delete` - Delete level
- `GET /admin/subjects` - Manage subjects
- `POST /admin/subjects` - Add new subject
- `POST /admin/subjects/:id/delete` - Delete subject
- `GET /admin/teachers` - Manage teachers
- `POST /admin/teachers/:id/approve` - Approve teacher
- `POST /admin/teachers/:id/delete` - Delete teacher
- `GET /admin/students` - Manage students
- `POST /admin/students/:id/delete` - Delete student

### Teacher Routes
- `GET /teacher/login` - Teacher login page
- `GET /teacher/dashboard` - Teacher dashboard
- `GET /teacher/subjects` - Manage subjects and chapters
- `GET /teacher/subjects/:id` - View subject details
- `POST /teacher/subjects` - Add subject or chapter
- `POST /teacher/subjects/:id/units` - Add chapter to subject
- `GET /teacher/students` - Manage students
- `POST /teacher/students/:id/approve` - Approve student
- `POST /teacher/students/:id/reject` - Reject student
- `GET /teacher/quizzes` - Manage quizzes
- `POST /teacher/quizzes` - Create new quiz
- `GET /teacher/quizzes/:id/questions` - Add questions
- `POST /teacher/quizzes/:id/questions` - Add question
- `GET /teacher/assignments` - Manage assignments
- `POST /teacher/assignments` - Create assignment
- `GET /teacher/materials` - Manage materials
- `POST /teacher/materials` - Create material
- `GET /teacher/results` - View quiz results

### Student Routes
- `GET /student/login` - Student login page
- `GET /student/dashboard` - Student dashboard
- `GET /student/materials` - View materials
- `GET /student/assignments` - View assignments
- `GET /student/quizzes` - View available quizzes
- `GET /student/quizzes/:id/take` - Take quiz
- `POST /student/quizzes/:id/submit` - Submit quiz
- `GET /student/quizzes/:id/result` - View quiz result

## Security Features

- **Password Hashing**: All passwords are hashed using bcryptjs
- **Session Management**: Secure session-based authentication
- **Role-based Access**: Different access levels for admin, teacher, and student
- **Input Validation**: Server-side validation for all forms
- **SQL Injection Prevention**: Parameterized queries using sqlite3
- **File Upload Security**: Controlled file uploads with type validation

## Responsive Design

The application is fully responsive and works on:
- Desktop computers
- Tablets
- Mobile phones
- Various screen sizes and orientations

## Browser Compatibility

- Chrome (recommended)
- Firefox
- Safari
- Edge
- Mobile browsers

## Development

### Running in Development Mode
```bash
npm run dev
```
This uses nodemon for automatic server restarts when files change.

### Adding New Features
1. Create route handlers in the appropriate route file
2. Add database tables if needed in `server.js`
3. Create corresponding view templates
4. Add any necessary API endpoints
5. Update navigation in `main.hbs` layout

## Troubleshooting

### Common Issues

1. **Port already in use**
   - Change the PORT in server.js or kill the process using port 3000

2. **Database errors**
   - Delete `tsmis.db` and restart the server to recreate the database

3. **File upload issues**
   - Ensure the `uploads/` directory exists and has write permissions

4. **Module not found**
   - Run `npm install` to ensure all dependencies are installed

### Database Reset
To reset the database:
1. Stop the server
2. Delete `tsmis.db`
3. Restart the server - it will create a new database

## Contributing

This is a complete educational project. Feel free to:
- Add new features
- Improve the UI/UX
- Enhance security
- Add more quiz types
- Implement real-time notifications

## License

This project is created for educational purposes. Feel free to use and modify as needed.

## Support

For questions or issues:
1. Check the troubleshooting section
2. Review the code comments
3. Examine the database schema
4. Test with the default admin account

## Future Enhancements

Potential improvements:
- Email notifications
- Real-time chat between teachers and students
- More quiz question types (true/false, fill-in-the-blank)
- Calendar integration for assignments
- Export results to PDF/Excel
- Multi-language support
- Advanced reporting and analytics
- Mobile app version

---

**TSMIS v1.0** - Bridging Education Through Technology