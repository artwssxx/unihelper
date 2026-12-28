# Слои логотипа из components/brand/logoPaths.ts → logo.json для scenes.py.
# Запуск из корня репозитория: python3 brand/render/logo_json.py /tmp/logo.json
import json, re, sys
s = open('components/brand/logoPaths.ts').read()
layers = [{'t': t, 'c': h, 'd': d} for t, h, d in re.findall(r'\{ token: "([^"]+)", hex: "([^"]+)", d: "([^"]+)" \}', s)]
json.dump(layers, open(sys.argv[1], 'w'))
print(len(layers), 'слоёв')
