
// import filterFields from '/lib/bobber/control/filterSorting/filterFields.js';


let filterFields = {

	//Cинтаксисе fields в конфиге filter:

	//	title — обычное текстовое поле таблицы.

	//	status{ id, code } — JSON-объект, ищем в конкретных ключах.

	//	status{} — JSON-объект, ищем по всем текстовым значениям объекта.

	//	tags[] — плоский массив JSON (строки или числа).

	//	tasks[ { title, desc } ] — массив JSON-объектов, ищем в конкретных ключах.

	//	tasks[ {} ] — массив JSON-объектов, ищем вообще по всем полям каждого объекта.

	parseList( fields ){

		// 1. Попилим строку по запятым вручную, учитывая уровни вложенности скобок [ ] и { }
		let fieldList = [];
		let currentField = "";
		let bracketLevel = 0;

		for( let i = 0; i < fields.length; i++ ){

			let char = fields[i];

			if( char === '[' || char === '{' ){

				bracketLevel++;

			} else

			if( char === ']' || char === '}' ){

				bracketLevel--;

			}

			// Если встретили запятую на верхнем уровне (вне скобок) — это разделитель полей

			if( char === ',' && bracketLevel === 0 ){

				fieldList.push( currentField.trim() );

				currentField = "";

			} else {

				currentField += char;

			}

		}

		if( currentField.trim() ){

			fieldList.push( currentField.trim() );

		}

		return fieldList;

	},

	parseToken( fieldStr ){

		// 1. Массив объектов: tasks[{title, desc}] или tasks[{}]
		if( fieldStr.includes( '[{' ) && fieldStr.endsWith( '}]' ) ){

			let parts = fieldStr.split( '[{' );

			let columnName = parts[0].trim();

			let keysStr = parts[1].replace( '}]', '' ).trim();

			let keys = keysStr ? keysStr.split( ',' ).map( k => k.trim() ) : [];

			return { column: columnName, structure: 'array_of_objects', keys };

		}

		// 2. Плоский массив: tags[]
		if( fieldStr.endsWith( '[]' ) ){

			let columnName = fieldStr.replace( '[]', '' ).trim();

			return { column: columnName, structure: 'flat_array', keys: [] };

		 }

		// 3. Одиночный объект: status{id, code} или status{}
		if( fieldStr.includes( '{' ) && fieldStr.endsWith( '}' ) ){

			let parts = fieldStr.split( '{' );

			let columnName = parts[0].trim();

			let keysStr = parts[1].replace( '}', '' ).trim();

			let keys = keysStr ? keysStr.split( ',' ).map( k => k.trim() ) : [];

			return { column: columnName, structure: 'object', keys };

		}

		// 4. Обычная колонка таблицы (например: title)
		return { column: fieldStr, structure: 'column', keys: [] };

	},

	isEmpty( value ){

		return  value === undefined || 
				value === null || 
				value === '' || 
				( Array.isArray( value ) && value .length === 0 );

	}

}

export default filterFields;