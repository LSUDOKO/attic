; Copies the video BIOS fonts to Y:\FONTS.BIN, so the host can recognise characters exactly.
; It was run once inside the emulator to make fonts.bin: nasm -f bin fonts.asm -o fonts.com
org 100h
        mov ah,3Ch
        xor cx,cx
        mov dx,name
        int 21h
        mov [handle],ax
        mov si,table
.next:  lodsb
        cmp al,0FFh
        je .done
        mov bh,al
        lodsw
        push si
        push ax
        mov ax,1130h
        int 10h         ; ES:BP = font
        pop cx
        mov bx,[handle]
        mov dx,bp
        push ds
        push es
        pop ds
        mov ah,40h
        int 21h
        pop ds
        pop si
        jmp .next
.done:  mov ah,3Eh
        mov bx,[handle]
        int 21h
        ret
table:  db 3
        dw 128*8
        db 4
        dw 128*8
        db 2
        dw 256*14
        db 6
        dw 256*16
        db 5            ; 9-dot replacements: a character code, then its rows, ending with code 0
        dw 20*15+1
        db 7
        dw 19*17+1
        db 0FFh
name:   db 'Y:\FONTS.BIN',0
handle: dw 0
