
//import valueByPath from '/lib/bobber/utils/valueByPath.js';

"use strict";

let valueByPath = {

	get( data, path, defaultValue ){

		let result = parsePath( path ).reduce( ( acc, key ) => acc?.[key], data );

		return result ?? defaultValue;

	},

	set( data, path, value ){

		let keys = parsePath( path );

		let lastKey = keys.pop();

		let parent = keys.reduce( ( acc, key, index ) => {

			if( acc[key] === undefined || acc[key] === null) {

				let nextKey = keys[index + 1] ?? lastKey;

				acc[key] = !isNaN( Number( nextKey ) ) ? [] : {};

			}

			return acc[key];

		}, data );

		parent[ lastKey ] = value;

		return { parent, key: lastKey };

	},

	copy( source, receiver, path, defaultValue ){

		let data = this.get( source, path, defaultValue );

		this.set( receiver, path, data );

	},

	remove( data, path ){

		let keys = parsePath( path );

		if( keys.length === 0 ) return data;

		let lastKey = keys.pop();

		let parent = keys.reduce( ( acc, key ) => acc?.[key], data );

		if( parent !== undefined && parent !== null ){

			delete parent[ lastKey ];

		}

		return { parent, key: lastKey };

	},

	parent( data, path ){

		let keys = parsePath( path );

		if( keys.length === 0 ) return null;

		let lastKey = keys.pop();

		let parent = keys.reduce( ( acc, key, index ) => {

			if( acc[key] === undefined || acc[key] === null ){

				let nextKey = keys[index + 1] ?? lastKey;

				acc[key] = !isNaN( Number( nextKey ) ) ? [] : {};

			}

			return acc[key];

		}, data );

		return parent;

	}

}

function parsePath( path ){

	return path.split(/[.[\]]/).filter( Boolean );

}


export default valueByPath;
