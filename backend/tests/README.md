# Test Execution Guide

## How to Run Tests

```bash
cd backend
npm test
```

## Current Test Files

- `query.test.ts`: buildFluxQuery function TDD tests
  - Minimum required parameters test
  - Time range, fields, filters parameters test
  - Combined parameters test

## Troubleshooting

### Jest related errors
```bash
# Reinstall Jest
npm install --save-dev jest @types/jest ts-jest
```

### TypeScript compilation errors
```bash
# Check TypeScript build
npm run build
```

## Notes

- Tests are written using TDD (Test Driven Development) approach
- OR operator and parentheses handling will be added after team discussion