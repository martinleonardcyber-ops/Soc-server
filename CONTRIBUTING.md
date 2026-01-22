# Contributing to SOC Server

First off, thank you for considering contributing to SOC Server! It's people like you that make this tool better for everyone.

## Code of Conduct

By participating in this project, you are expected to uphold our Code of Conduct:

- Be respectful and inclusive
- Be patient and welcoming
- Be thoughtful in your communication
- Focus on what is best for the community

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check the existing issues to avoid duplicates. When you create a bug report, include as many details as possible:

- **Use a clear and descriptive title**
- **Describe the exact steps to reproduce the problem**
- **Provide specific examples**
- **Describe the behavior you observed and what you expected**
- **Include logs and error messages**
- **Include your environment details** (OS, Node.js version, etc.)

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues. When creating an enhancement suggestion:

- **Use a clear and descriptive title**
- **Provide a detailed description of the suggested enhancement**
- **Explain why this enhancement would be useful**
- **List any alternative solutions you've considered**

### Pull Requests

1. **Fork the repository** and create your branch from `main`
2. **Install dependencies**: `npm install`
3. **Make your changes**
4. **Add tests** for any new functionality
5. **Ensure tests pass**: `npm test`
6. **Ensure linting passes**: `npm run lint`
7. **Format your code**: `npm run format`
8. **Commit your changes** with a descriptive commit message
9. **Push to your fork** and submit a pull request

## Development Setup

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/Soc-server.git
cd Soc-server

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Start development server
npm run dev
```

## Coding Standards

### TypeScript

- Use TypeScript for all new code
- Enable strict mode
- Avoid `any` type when possible
- Use interfaces for object shapes
- Document complex functions with JSDoc comments

### Code Style

- Use 2 spaces for indentation
- Use single quotes for strings
- Use semicolons
- Maximum line length: 100 characters
- Use meaningful variable and function names

### Testing

- Write tests for new features
- Maintain test coverage above 70%
- Use descriptive test names
- Test both success and failure cases

### Commit Messages

Follow conventional commits:

```
type(scope): description

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

Examples:
```
feat(api): add endpoint for security reports
fix(monitor): resolve CPU usage calculation issue
docs(readme): update installation instructions
```

## Project Structure

```
src/
├── api/           # REST API endpoints and middleware
├── config/        # Configuration management
├── monitors/      # System and security monitors
├── services/      # Discord, alerts, and other services
├── types/         # TypeScript type definitions
├── utils/         # Utility functions and logger
└── index.ts       # Application entry point
```

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

## Building

```bash
# Build for production
npm run build

# Clean build directory
npm run clean
```

## Documentation

- Update README.md for user-facing changes
- Add JSDoc comments for public APIs
- Include code examples where appropriate
- Keep the CHANGELOG.md updated

## Questions?

Feel free to open an issue with your question or reach out via GitHub Discussions.

Thank you for contributing! 🎉
