; Stays in memory while the person's program runs, and does two things that the host can't do:
;  1. Each time a program starts COMMAND.COM, it adds one byte to Y:\SHELLS. Words typed into DOS prove nothing about the program.
;  2. After each write to a file, it makes the emulator hand the bytes over. Otherwise a program that keeps its data
;     file open would lose its last records when the machine stops.
; Built with: nasm -f bin watch.asm -o watch.com
org 100h
        jmp setup

old:    dd 0
name:   db 'Y:\SHELLS',0
shell:  db 'COMMAND.COM'
SHELL_LENGTH equ $ - shell

handler:
        cmp ah,4Bh
        je .start
        cmp ah,40h
        je .write
        cmp ah,68h
        je .write
        jmp far [cs:old]

.write: cmp bx,5                ; the first five are the screen, keyboard and printer
        jb .pass
        pushf
        call far [cs:old]
        pushf
        push ax
        push cx
        push dx
        mov ax,4201h            ; moving by nothing makes the emulator write out what it still holds
        xor cx,cx
        xor dx,dx
        pushf
        call far [cs:old]
        pop dx
        pop cx
        pop ax
        popf
        sti
        retf 2
.pass:  jmp far [cs:old]

.start: push ax
        push bx
        push cx
        push dx
        push si
        push di
        push ds
        push es
        cld
        mov si,dx
        push cs
        pop es
.from:  mov bx,si               ; does COMMAND.COM begin here?
        mov di,shell
        mov cx,SHELL_LENGTH
.same:  lodsb
        test al,al
        jz .other
        cmp al,'a'
        jb .upper
        cmp al,'z'
        ja .upper
        sub al,20h
.upper: scasb
        jne .next
        loop .same
        call note
        jmp .other
.next:  lea si,[bx+1]
        jmp .from
.other: pop es
        pop ds
        pop di
        pop si
        pop dx
        pop cx
        pop bx
        pop ax
        jmp far [cs:old]

note:   push cs
        pop ds
        mov dx,name
        mov ax,3D01h
        pushf
        call far [cs:old]
        jnc .open
        mov ah,3Ch
        xor cx,cx
        pushf
        call far [cs:old]
        jc .done
.open:  mov bx,ax
        mov ax,4202h
        xor cx,cx
        xor dx,dx
        pushf
        call far [cs:old]
        mov ah,40h
        mov cx,1
        mov dx,name
        pushf
        call far [cs:old]
        mov ah,3Eh
        pushf
        call far [cs:old]
.done:  ret

setup:  mov ax,3521h
        int 21h
        mov [old],bx
        mov [old+2],es
        mov dx,handler
        mov ax,2521h
        int 21h
        mov es,[2Ch]            ; our copy of the environment isn't needed
        mov ah,49h
        int 21h
        mov dx,setup+15
        shr dx,4
        mov ax,3100h
        int 21h
