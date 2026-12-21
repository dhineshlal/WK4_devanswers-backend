import checkFile from 'eslint-plugin-check-file';

export default [
    {
        files: ['**/*.js'],
        plugins: {
            'check-file': checkFile,
        },
        rules: {
            'check-file/folder-naming-convention': [
                'error',
                {
                    'src/**/': 'CAMEL_CASE',
                    'tests/**/': 'CAMEL_CASE',
                },
            ],
        },
    },
    {
        files: ['**/*.js'],
        ignores: ['**/src/models/**', '**/src/scripts/**', '**/*.config.js'],
        rules: {
            'check-file/filename-naming-convention': [
                'error',
                {
                    '**/*.js': 'CAMEL_CASE',
                },
                {
                    ignoreMiddleExtensions: true,
                },
            ],
        },
    },
    {
        files: ['src/models/**/*.js'],
        rules: {
            'check-file/filename-naming-convention': [
                'error',
                {
                    '**/*.js': 'PASCAL_CASE',
                },
            ],
        },
    },
    {
        files: ['src/scripts/**/*.js'],
        rules: {
            'check-file/filename-naming-convention': [
                'error',
                {
                    '**/*.js': 'KEBAB_CASE',
                },
            ],
        },
    },
];
