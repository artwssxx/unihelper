// Metro: приложение берёт общий код сайта (чистая логика из ../lib, ../data, ../config) без копирования.
// Следим только за этими папками — не за всем репозиторием (там node_modules и .next сайта).
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const root = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);
config.watchFolders = ["lib", "data", "config"].map((d) => path.join(root, d));
// Пакеты — из node_modules приложения (у сайта свои версии React и т. п.). Общий код сайта пакетов не импортирует,
// а корневые node_modules Metro не видит (их нет в watchFolders) — вторая копия React не попадёт в сборку.
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];
module.exports = config;
