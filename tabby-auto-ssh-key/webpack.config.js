const path = require('path')

module.exports = {
    target: 'node',
    entry: './src/index.ts',
    devtool: 'source-map',
    output: {
        path: path.resolve(__dirname, 'dist'),
        filename: 'index.js',
        libraryTarget: 'umd',
        clean: true,
    },
    resolve: {
        extensions: ['.ts', '.js'],
    },
    externals: [
        'fs',
        'path',
        'os',
        'crypto',
        'buffer',
        'util',
        'rxjs',
        'rxjs/operators',
        /^@angular\/.*/,
        /^@ng-bootstrap\/.*/,
        /^tabby-.*/,
    ],
    module: {
        rules: [
            {
                test: /\.ts$/,
                use: {
                    loader: 'ts-loader',
                    options: {
                        configFile: path.resolve(__dirname, 'tsconfig.json'),
                    },
                },
                exclude: /node_modules/,
            },
            {
                test: /\.html$/,
                type: 'asset/source',
            },
            {
                test: /\.css$/,
                type: 'asset/source',
            },
        ],
    },
}
