
// import { downloadBlob, downloadJson } from '/lib/bobber/utils/fileDownloader.js';

"use strict";


function pathFileName( fileName ){

	// `${dbName}_backup_[dateLocale].db`
	// `${dbName}_backup_[dateTimeLocale].db`

    fileName ??= 'download_[dateTimeLocale]';

    let now = new Date();

    // 1. Локальная дата: получаем "ДД.ММ.ГГГГ" и превращаем в привычный "ГГГГ-ММ-ДД"
    // (Или можешь оставить ДД.ММ.ГГГГ, если тебе так больше нравится!)
    let [ d, m, y ] = now.toLocaleDateString( 'ru-RU' ).split( '.' );
    let dateLocale = `${y}-${m}-${d}`; 

    // 2. Локальное время: получаем "ЧЧ:ММ:СС" и меняем двоеточия на дефисы
    let timeStr = now.toLocaleTimeString( 'ru-RU' ).replace( /:/g, '-' );
    let dateTimeLocale = `${dateLocale}_${timeStr}`;

    return fileName
        .replace('[dateTimeLocale]', dateTimeLocale)
        .replace('[dateLocale]', dateLocale);

}

export function downloadBlob( blob, fileName ){

	let url = URL.createObjectURL( blob );

	let a = document.createElement( 'a' );

	a.href = url;

	a.download = pathFileName( fileName );

	document.body.appendChild( a );

	a.click();

	a.remove();


    // Ждем следующий кадр анимации (отработку клика) и вбрасываем очистку в очередь макрозадач
    requestAnimationFrame( () => {

        setTimeout( () => URL.revokeObjectURL( url ) );

    });

}

export function downloadJson( data, fileName ){

	let jsonStr = JSON.stringify( data, null, 2 );

	let blob = new Blob( [ jsonStr ], { type: 'application/json' } );

	downloadBlob( blob, fileName );

}

export function downloadText( text, fileName ){

	let blob = new Blob( [ text ] , { type: 'text/plain' } );

	downloadBlob( blob, fileName );

}

export function downloadImage( blob, fileName ){

	downloadBlob( blob, fileName );

}

export function downloadBinary( blob, fileName ){

	downloadBlob( blob, fileName );

}